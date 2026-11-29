export type QuestionSvgPalette = {
  background: string;
  foreground: string;
  mutedForeground: string;
  card: string;
  border: string;
  primary: string;
  primaryForeground: string;
};

export type QuestionSvgInput = {
  question: string;
  options: readonly string[];
  labels?: Record<string, string>;
  selectedOption?: string | null;
  numericLabels?: boolean;
  palette: QuestionSvgPalette;
};

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function latestQuestionText(value: string) {
  const withoutComments = value.replace(/\r?\n/g, "\n").replace(/<!--[\s\S]*?-->/g, "");
  const headings = [...withoutComments.matchAll(/(?:^|\n)\s*(?:\*\*)?Q\d+\.(?:\*\*)?/gi)];
  const lastHeading = headings[headings.length - 1];
  const question = lastHeading?.index === undefined
    ? withoutComments
    : withoutComments.slice(lastHeading.index).trim();

  return question
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:details|summary|div|p|em|strong|table|tbody|thead|tr|td|th|blockquote|ul|ol|li)(?:\s+[^>]*)?>/gi, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, "")
    .replace(/\|/g, "   ")
    .replace(/\*\*|__/g, "")
    .replace(/[*_~`]/g, "")
    .replace(/\$+/g, "")
    .replace(/\\(?:mathrm|text)\{([^{}]*)\}/g, "$1")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\(?:leq?|le)\b/g, "≤")
    .replace(/\\(?:geq?|ge)\b/g, "≥")
    .replace(/\\pm\b/g, "±")
    .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
    .replace(/\\([{}])/g, "$1")
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .join("\n")
    .trim();
}

function wrapText(value: string, limit: number) {
  const lines: string[] = [];

  for (const paragraph of value.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let line = "";
    for (const word of words) {
      const fragments = word.length > limit
        ? word.match(new RegExp(`.{1,${limit}}`, "gu")) ?? [word]
        : [word];
      for (const fragment of fragments) {
        if (line && line.length + fragment.length + 1 > limit) {
          lines.push(line);
          line = fragment;
        } else {
          line = line ? `${line} ${fragment}` : fragment;
        }
      }
    }
    if (line) lines.push(line);
  }

  return lines.length > 0 ? lines : [""];
}

function renderTextLines({
  lines,
  x,
  y,
  size,
  lineHeight,
  fill,
  weight = 400,
}: {
  lines: string[];
  x: number;
  y: number;
  size: number;
  lineHeight: number;
  fill: string;
  weight?: number;
}) {
  const spans = lines
    .map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escapeXml(line || " ")}</tspan>`)
    .join("");
  return `<text x="${x}" y="${y}" fill="${escapeXml(fill)}" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="${size}" font-weight="${weight}">${spans}</text>`;
}

export function questionSvgFileName(question: string) {
  const matches = [...question.replace(/\r?\n/g, "\n").matchAll(/Q\s*(\d+)\./gi)];
  const lastMatch = matches[matches.length - 1];
  return `snapsolve-question-${lastMatch?.[1] ?? "mcq"}.svg`;
}

export const DEFAULT_OBSIDIAN_NOTE_TITLE = "Snapsolve bio Quiz";

export function obsidianNoteFileName(noteTitle: string) {
  const title = noteTitle.trim().replace(/\.md$/i, "").trim();
  if (!title) throw new Error("Obsidian note ka naam likhein.");
  if (title === "." || title === ".." || /[\\/:*?"<>|\u0000-\u001f]/.test(title)) {
    throw new Error("Note ka naam likhein; folder path ya special characters use na karein.");
  }
  return `${title}.md`;
}

function safeQuestionId(questionKey?: string) {
  const fallback = globalThis.crypto?.randomUUID?.() ?? `save-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return (questionKey?.trim() || fallback)
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72) || `save-${Date.now()}`;
}

export function questionSvgObsidianFiles(
  question: string,
  svg: string,
  noteTitle = DEFAULT_OBSIDIAN_NOTE_TITLE,
  questionKey?: string,
) {
  const noteName = obsidianNoteFileName(noteTitle);
  const questionNumber = questionSvgFileName(question).replace(/^snapsolve-question-|\.svg$/g, "");
  const id = safeQuestionId(questionKey);
  const imageName = `snapsolve-question-${questionNumber}-${id}.svg`;
  const imagePath = `attachments/${imageName}`;
  const title = (latestQuestionText(question) || "SnapSolve question").replace(/\s+/g, " ").trim();
  const marker = `<!-- snapsolve-question:${id} -->`;
  const section = [marker, `## ${title}`, "", `![[${imagePath}]]`, ""].join("\n");
  return {
    noteName,
    imagePath,
    marker,
    section,
    emptyNote: `# ${noteName.replace(/\.md$/i, "")}\n\n${section}`,
    svg,
  };
}

export function buildQuestionSvg(input: QuestionSvgInput) {
  const question = latestQuestionText(input.question);
  const questionLines = wrapText(question, 62);
  const questionLineHeight = 38;
  const questionTop = 48;
  const optionGap = 14;
  const optionX = 36;
  const optionWidth = 888;
  const optionRows = input.options.map((option, index) => {
    const labelText = input.labels?.[option] ?? "";
    const lines = wrapText(latestQuestionText(labelText), 54);
    const height = Math.max(70, lines.length * 31 + 24);
    return { option, index, labelText, lines, height };
  });
  const optionsTop = questionTop + questionLines.length * questionLineHeight + 22;
  const height = optionsTop + optionRows.reduce((total, row) => total + row.height + optionGap, 0) - optionGap + 24;
  const pieces = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${height}" viewBox="0 0 960 ${height}" role="img" aria-labelledby="question-title">`,
    `<title id="question-title">${escapeXml(question)}</title>`,
    `<rect width="960" height="${height}" fill="${escapeXml(input.palette.background)}"/>`,
    renderTextLines({
      lines: questionLines,
      x: 40,
      y: questionTop + 26,
      size: 26,
      lineHeight: questionLineHeight,
      fill: input.palette.foreground,
      weight: 500,
    }),
  ];

  let y = optionsTop;
  for (const row of optionRows) {
    const selected = row.option === input.selectedOption;
    const checkboxX = optionX + 28;
    const checkboxY = y + (row.height - 24) / 2;
    const label = input.numericLabels
      ? String(row.index + 1)
      : row.labelText
        ? `(${row.option})`
        : row.option;
    pieces.push(
      `<rect x="${optionX}" y="${y}" width="${optionWidth}" height="${row.height}" rx="12" fill="${escapeXml(input.palette.card)}" stroke="${escapeXml(input.palette.border)}" stroke-width="2"/>`,
      `<rect x="${checkboxX}" y="${checkboxY}" width="24" height="24" rx="3" fill="${escapeXml(selected ? input.palette.primary : input.palette.background)}" stroke="${escapeXml(selected ? input.palette.primary : input.palette.mutedForeground)}" stroke-width="2"/>`,
    );
    if (selected) {
      pieces.push(`<path d="M ${checkboxX + 5} ${checkboxY + 12} l 5 5 l 10 -12" fill="none" stroke="${escapeXml(input.palette.primaryForeground)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    pieces.push(
      renderTextLines({
        lines: [label],
        x: optionX + 72,
        y: y + row.height / 2 + 8,
        size: 22,
        lineHeight: 28,
        fill: input.palette.mutedForeground,
        weight: 600,
      }),
    );
    if (row.labelText) {
      pieces.push(
        renderTextLines({
          lines: row.lines,
          x: optionX + 140,
          y: y + 26,
          size: 23,
          lineHeight: 31,
          fill: input.palette.foreground,
        }),
      );
    }
    y += row.height + optionGap;
  }

  pieces.push("</svg>");
  return pieces.join("\n");
}
