import { ExternalLink } from "lucide-react";
import { BookOpen, ChevronRight, Search } from "@/components/attached-svg-icons";
import { MessageResponse } from "@/components/ai-elements/message";
import { DiagramCard } from "@/components/diagram-card";
import { isRenderableSvg, splitDiagrams } from "@/lib/diagrams";
import { normalizeMath } from "@/lib/math-format";
import { stripCards } from "@/lib/srs";
import { splitToggles } from "@/lib/toggles";
import {
  extractNcertReferencesFromText,
  googleSearchUrl,
  mergeNcertReferences,
  ncertReferencesFromParts,
  ncertReferenceUrl,
} from "@/lib/answer-sources";

/**
 * Renders one assistant answer: the written steps plus any diagram Claude drew
 * for it, in the order they arrived.
 */
/** Put MCQ options written on one line onto separate lines. */
export function splitOptions(text: string) {
  return text
    .split("\n")
    .map((l) => (/\(A\)/.test(l) && /\(B\)/.test(l) ? l.replace(/\s+(?=\([B-D]\)\s)/g, "  \n") : l))
    .join("\n");
}

export function AssistantAnswer({
  text,
  isAnimating,
  compact = false,
  boldQuestion = false,
  question = "",
  ncertParts = [],
  showSourceLinks = true,
}: {
  text: string;
  isAnimating: boolean;
  compact?: boolean;
  boldQuestion?: boolean;
  question?: string;
  ncertParts?: unknown[];
  showSourceLinks?: boolean;
}) {
  const parsed = extractNcertReferencesFromText(stripCards(text));
  const references = mergeNcertReferences([
    ...ncertReferencesFromParts(ncertParts),
    ...parsed.references,
  ]);
  const book = references.find((reference) => reference.book)?.book;
  const segments = splitDiagrams(splitOptions(parsed.text));

  return (
    <div className={`assistant-answer flex w-full flex-col ${compact ? "gap-2" : "gap-3"} ${boldQuestion ? 'study-question-bold' : ''}`}>
      {segments.map((s, i) => {
        if (s.kind === "diagram" && !(s.complete && !isRenderableSvg(s.svg))) {
          return <DiagramCard key={i} svg={s.svg} complete={s.complete} />;
        }
        const md = s.kind === "text" ? s.text : "```svg\n" + s.svg + "\n```";
        // Toggles render as real <details>: the body is re-rendered as markdown
        // so headings, lists, tables and callouts stay formatted inside the fold.
        return splitToggles(md).map((t, j) =>
          t.kind === "toggle" ? (
            <details key={`${i}-${j}`} className="group w-fit max-w-full">
              <summary className="inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
                <span className="min-w-0 break-words">{t.summary}</span>
              </summary>
              <div className="mt-2 max-w-xl rounded-md border border-border/70 bg-card/60 px-3 py-2.5">
                <MessageResponse isAnimating={isAnimating}>{normalizeMath(t.body)}</MessageResponse>
              </div>
            </details>
          ) : (
            <MessageResponse key={`${i}-${j}`} isAnimating={isAnimating}>
              {normalizeMath(t.text)}
            </MessageResponse>
          ),
        );
      })}
      {showSourceLinks && (references.length > 0 || question.trim()) && (
        <div className="mt-1 flex flex-wrap items-start justify-between gap-2 text-sm">
          {references.length > 0 && (
            <details className="group w-fit min-w-0 max-w-full">
              <summary className="inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
                <BookOpen className="size-3.5 shrink-0" />
                <span>NCERT reference</span>
                <ChevronRight className="size-3 shrink-0 transition-transform group-open:rotate-90" />
              </summary>
              <div className="mt-2 max-w-xl space-y-3 rounded-md border border-border/70 bg-card/60 p-3 text-xs text-muted-foreground">
                {book && <p className="font-medium text-foreground">{book}</p>}
                {references.map((reference, index) => (
                  <div key={reference.url ?? `${reference.title}-${index}`} className="space-y-1.5">
                    {reference.url ? (
                      <a href={ncertReferenceUrl(reference)} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
                        <span className="min-w-0 break-words">{reference.title}</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </a>
                    ) : reference.title !== "NCERT reference" && <p className="font-medium text-foreground">{reference.title}</p>}
                    {reference.excerpt && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          {reference.verified
                            ? `Official NCERT passage${reference.pdfPage ? ` · PDF page ${reference.pdfPage}` : ""}`
                            : "Passage not verified against the opened textbook"}
                        </p>
                        {reference.verified ? (
                          <p className="break-words leading-relaxed">
                            <mark className="rounded-sm bg-accent px-0.5 text-accent-foreground">{reference.excerpt}</mark>
                          </p>
                        ) : (
                          <p className="break-words leading-relaxed">{reference.excerpt}</p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}
          {question.trim() && (
            <a href={googleSearchUrl(question, book)} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              <Search className="size-3.5" />Google
            </a>
          )}
        </div>
      )}
    </div>
  );
}
