import { describe, expect, it } from "vitest";
import { buildQuestionSvg, questionSvgFileName, questionSvgObsidianFiles, type QuestionSvgPalette } from "./question-svg";

const palette: QuestionSvgPalette = {
  background: "surface",
  foreground: "ink",
  mutedForeground: "muted-ink",
  card: "paper",
  border: "line",
  primary: "brand",
  primaryForeground: "brand-ink",
};

describe("quiz question SVG", () => {
  it("exports only the current question, safely escapes text, and keeps option order and selection", () => {
    const svg = buildQuestionSvg({
      question: "Wrong answer and earlier question.\n**Score: 0/4**\n**Q4.** Is 3 < 5 & 5 > 3?\n<!--quiz {\"options\":[\"A\",\"B\"]}-->",
      options: ["A", "B"],
      labels: { A: "Sertoli cells", B: 'Leydig & <img src=x onerror="bad"> cells' },
      selectedOption: "B",
      palette,
    });

    expect(svg).toContain("Q4. Is 3 &lt; 5 &amp; 5 &gt; 3?");
    expect(svg).not.toContain("Wrong answer");
    expect(svg).toContain("Sertoli cells");
    expect(svg.indexOf("Sertoli cells")).toBeLessThan(svg.indexOf("Leydig &amp;"));
    expect(svg).toContain("&lt;img src=x onerror=&quot;bad&quot;&gt;");
    expect(svg).toContain('fill="brand"');
    expect(svg).toContain('stroke="brand-ink"');
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
  });

  it("wraps long question and option text into a taller standalone file", () => {
    const svg = buildQuestionSvg({
      question: `Q2. ${"A long question phrase ".repeat(12)}`,
      options: ["A"],
      labels: { A: "A long option phrase ".repeat(12) },
      palette,
    });

    const height = Number(/height="(\d+)"/.exec(svg)?.[1] ?? 0);
    expect(height).toBeGreaterThan(200);
    expect(svg.split("<tspan").length).toBeGreaterThan(4);
  });

  it("uses the displayed question number in the download filename", () => {
    expect(questionSvgFileName("Earlier text\n**Q4.** Which cells secrete androgens?")).toBe(
      "snapsolve-question-4.svg",
    );
  });

  it("prepares a question section and SVG embed for the selected Obsidian note", () => {
    const question = "Earlier text\n**Q4.** Which cells secrete androgens?";
    const files = questionSvgObsidianFiles(question, "<svg>question</svg>", "Snapsolve bio Quiz", "chat-q4");

    expect(files.noteName).toBe("Snapsolve bio Quiz.md");
    expect(files.imagePath).toBe("attachments/snapsolve-question-4-chat-q4.svg");
    expect(files.section).toContain("## Q4. Which cells secrete androgens?");
    expect(files.section).toContain("![[attachments/snapsolve-question-4-chat-q4.svg]]");
    expect(files.emptyNote).toContain("# Snapsolve bio Quiz");
    expect(files.svg).toBe("<svg>question</svg>");
  });

  it("rejects an empty note name or a Vault path as the note name", () => {
    expect(() => questionSvgObsidianFiles("Q1. Test?", "<svg />", "  ")).toThrow("Obsidian note ka naam likhein.");
    expect(() => questionSvgObsidianFiles("Q1. Test?", "<svg />", "../outside")).toThrow("folder path");
  });
});
