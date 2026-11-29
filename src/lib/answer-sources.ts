import { isNcertUrl } from "@/lib/agent/ncert";

export type NcertReference = {
  title: string;
  url?: string;
  excerpt?: string;
  book?: string;
  verified?: boolean;
  pdfPage?: number;
};

export type AnswerReferenceText = {
  text: string;
  references: NcertReference[];
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function safeNcertUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && isNcertUrl(url.href) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function mergeNcertReferences(references: NcertReference[]): NcertReference[] {
  const merged = new Map<string, NcertReference>();
  for (const reference of references) {
    const key = reference.url ?? `${reference.title}:${reference.excerpt ?? ""}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, reference);
      continue;
    }
    const preferred = reference.verified && !existing.verified ? reference : existing;
    const fallback = preferred === reference ? existing : reference;
    const combined: NcertReference = { ...fallback, ...preferred };
    if (!combined.excerpt && fallback.excerpt) combined.excerpt = fallback.excerpt;
    if (!combined.book && fallback.book) combined.book = fallback.book;
    if (!combined.pdfPage && fallback.pdfPage) combined.pdfPage = fallback.pdfPage;
    if (existing.verified || reference.verified) combined.verified = true;
    merged.set(key, combined);
  }
  return [...merged.values()];
}

/** Pulls official search results and exact passages read from completed NCERT tools. */
export function ncertReferencesFromParts(parts: unknown[]): NcertReference[] {
  const references: NcertReference[] = [];

  for (const value of parts) {
    const part = record(value);
    if (part?.["state"] !== "output-available") continue;
    const output = record(part["output"]);
    if (!output) continue;

    if (part["type"] === "tool-ncert_read") {
      const url = safeNcertUrl(text(output["url"]));
      const sourceText = text(output["text"]);
      if (!url || !sourceText) continue;
      const pageMatch = sourceText.match(/\[Page\s+(\d+)\]/i);
      const pdfPage = pageMatch?.[1] ? Number(pageMatch[1]) : undefined;
      const excerpt = sourceText.replace(/\[Page\s+\d+\]\s*/gi, "").trim();
      if (!excerpt) continue;
      references.push({
        title: text(output["title"]) || "Official NCERT passage",
        url,
        excerpt,
        verified: true,
        ...(pdfPage && Number.isInteger(pdfPage) && pdfPage > 0 ? { pdfPage } : {}),
      });
      continue;
    }

    if (part["type"] !== "tool-ncert_search") continue;

    const referenceCount = references.length;
    const book = text(output["book"]);
    const results = Array.isArray(output["results"]) ? output["results"] : [];
    for (const value of results) {
      const result = record(value);
      if (!result) continue;
      const url = safeNcertUrl(text(result["url"]));
      if (!url) continue;
      const title = text(result["title"]) || book || "NCERT textbook";
      const excerpt = text(result["excerpt"]);
      references.push({ title, url, ...(excerpt ? { excerpt } : {}), ...(book ? { book } : {}) });
    }

    if (references.length === referenceCount) {
      const bookUrl = safeNcertUrl(text(output["bookUrl"]));
      if (bookUrl) {
        const error = text(output["error"]);
        references.push({
          title: book || "NCERT textbook index",
          url: bookUrl,
          excerpt: error || "No exact passage was returned. Open the official NCERT textbook index.",
          ...(book ? { book } : {}),
        });
      }
    }
  }

  return mergeNcertReferences(references);
}

/** Opens a verified NCERT PDF at the extracted PDF page when that marker exists. */
export function ncertReferenceUrl(reference: NcertReference): string | undefined {
  if (!reference.url) return undefined;
  if (!reference.pdfPage) return reference.url;
  try {
    const url = new URL(reference.url);
    if (!url.pathname.toLowerCase().endsWith(".pdf")) return reference.url;
    url.hash = `page=${reference.pdfPage}`;
    return url.toString();
  } catch {
    return reference.url;
  }
}

function ncertLinks(line: string): NcertReference[] {
  const references: NcertReference[] = [];
  const markdownLink = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  for (const match of line.matchAll(markdownLink)) {
    const url = safeNcertUrl(match[2] ?? "");
    if (url) references.push({ title: text(match[1]) || "NCERT reference", url });
  }

  const rawUrl = /https?:\/\/[^\s)>]+/g;
  for (const match of line.matchAll(rawUrl)) {
    const url = safeNcertUrl((match[0] ?? "").replace(/[.,;]+$/, ""));
    if (url) references.push({ title: "NCERT reference", url });
  }
  return mergeNcertReferences(references);
}

/** Removes NCERT citation lines from answer prose so they can be shown as an expandable source chip. */
export function extractNcertReferencesFromText(source: string): AnswerReferenceText {
  const references: NcertReference[] = [];
  const kept: string[] = [];

  for (const line of source.split("\n")) {
    const explicitReference = /^\s*(?:[-*]\s*)?(?:\*\*)?ncert\s+(?:reference|source)\b(?:\*\*)?\s*:?/i.test(line);
    const sourceLine = /^\s*(?:[-*]\s*)?(?:\*\*)?sources?\b(?:\*\*)?\s*:/i.test(line);
    const found = ncertLinks(line);

    if (explicitReference) {
      references.push(...found);
      const detail = line
        .replace(/^\s*(?:[-*]\s*)?(?:\*\*)?ncert\s+(?:reference|source)\b(?:\*\*)?\s*:?/i, "")
        .replace(/\[[^\]]+\]\(https?:\/\/[^\s)]+\)/g, "")
        .replace(/https?:\/\/[^\s)>]+/g, "")
        .trim();
      if (detail) references.push({ title: "NCERT reference", excerpt: detail });
      continue;
    }

    if (sourceLine && found.length) {
      references.push(...found);
      const remainder = line
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (link, _label: string, url: string) => safeNcertUrl(url) ? "" : link)
        .replace(/https?:\/\/[^\s)>]+/g, (url) => safeNcertUrl(url) ? "" : url)
        .replace(/^\s*(?:[-*]\s*)?(?:\*\*)?sources?\b(?:\*\*)?\s*:/i, "Sources:")
        .replace(/\s{2,}/g, " ")
        .trim();
      if (remainder && remainder !== "Sources:") kept.push(remainder);
      continue;
    }

    kept.push(line);
  }

  return {
    text: kept.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    references: mergeNcertReferences(references),
  };
}

/** Sends the complete question to Google, preserving its wording and answer choices. */
export function googleSearchUrl(question: string, book?: string): string {
  const normalize = (value: string) => value.normalize("NFKC").replace(/\s+/gu, " ").trim();
  const fullQuestion = normalize(question);
  const bookTitle = normalize(book ?? "").replace(/^NCERT\s*/i, "");
  const includesBook = bookTitle && fullQuestion.toLowerCase().includes(bookTitle.toLowerCase());
  const startsWithNcert = /^NCERT\b/i.test(fullQuestion);
  const prefix = includesBook || startsWithNcert
    ? ""
    : ["NCERT", bookTitle].filter(Boolean).join(" ");
  const query = [prefix, fullQuestion].filter(Boolean).join(" ");
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}