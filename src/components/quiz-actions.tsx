import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FolderOpen, Lightbulb, Save, SkipForward, Square, Timer } from "lucide-react";
import { Download, FileText } from "@/components/attached-svg-icons";
import { useQuizTimerPreference } from '@/lib/quiz-timer-preference';
import { MessageResponse } from "@/components/ai-elements/message";
import { normalizeMath } from "@/lib/math-format";
import { buildQuestionSvg, DEFAULT_OBSIDIAN_NOTE_TITLE, questionSvgFileName, type QuestionSvgPalette } from "@/lib/question-svg";
import { downloadBlob } from "@/lib/transcript-export";
import { chooseObsidianVault, saveQuestionToObsidianVault, VAULT_FRAME_MESSAGE } from "@/lib/obsidian-vault";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNumericAnswerLabels, useQuizKeyboardShortcuts } from '@/lib/quiz-label-preference';
import { quizAnswerForKey } from '@/lib/quiz-shortcuts';

/** Compact checkbox-card answer list for the open quiz question, with optional auto-skip timer. */
export function QuizActions({ options, labels = {}, onSend, questionKey, questionText, selectedAnswer, disabled = false, chatHidden = false, onChatHidden, answersOnly = false, timed = false, timerPaused = false, retryKey = 0, saveToObsidian = false }: { options: string[]; labels?: Record<string, string>; onSend: (text: string) => void | boolean; questionKey?: string; questionText?: string; selectedAnswer?: string | undefined; disabled?: boolean; chatHidden?: boolean; onChatHidden?: (hidden: boolean) => void; answersOnly?: boolean; timed?: boolean; timerPaused?: boolean; retryKey?: number; saveToObsidian?: boolean }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [numericLabels] = useNumericAnswerLabels();
  const [keyboardEnabled] = useQuizKeyboardShortcuts();
  const { seconds: limit } = useQuizTimerPreference();
  const [left, setLeft] = useState(0);
  const [downloadError, setDownloadError] = useState("");
  const [downloadStatus, setDownloadStatus] = useState("");
  const [obsidianNoteTitle, setObsidianNoteTitle] = useState(DEFAULT_OBSIDIAN_NOTE_TITLE);
  const answered = useRef(false);
  const expiresAt = useRef<number | null>(null);
  const remainingSeconds = useRef(limit);
  const latestSend = useRef(onSend);
  latestSend.current = onSend;

  useEffect(() => { answered.current = false; setPicked(null); setLeft(limit); remainingSeconds.current = limit; expiresAt.current = null; }, [questionKey, retryKey]);
  useEffect(() => { setLeft(limit); remainingSeconds.current = limit; expiresAt.current = null; }, [limit]);
  useEffect(() => {
    if ((answersOnly && !timed) || timerPaused || disabled || selectedAnswer || !limit || picked || answered.current || options.length === 0) return;
    expiresAt.current ??= Date.now() + remainingSeconds.current * 1000;
    const tick = () => {
      if (answered.current || expiresAt.current === null) return;
      const remaining = Math.max(0, Math.ceil((expiresAt.current - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) {
        answered.current = true;
        if (latestSend.current('skip') === false) { answered.current = false; expiresAt.current = Date.now() + 1000; }
      }
    };
    const t = setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); if (expiresAt.current !== null) { remainingSeconds.current = Math.max(0, Math.ceil((expiresAt.current - Date.now()) / 1000)); expiresAt.current = null; } };
  }, [limit, picked, options.length, disabled, selectedAnswer, answersOnly, timed, timerPaused, questionKey, retryKey]);

  const choose = (o: string) => { if (disabled || answered.current) return; answered.current = true; if (onSend(o) === false) { answered.current = false; return; } setPicked(o); };
  const command = (text: string) => { if (disabled || answered.current) return; answered.current = true; if (onSend(text) === false) answered.current = false; };
  const makeQuestionSvg = () => {
    if (!questionText?.trim() || options.length === 0) return;
    const style = getComputedStyle(document.documentElement);
    const token = (name: string) => style.getPropertyValue(name).trim() || "currentColor";
    const palette: QuestionSvgPalette = {
      background: token("--background"),
      foreground: token("--foreground"),
      mutedForeground: token("--muted-foreground"),
      card: token("--card"),
      border: token("--border"),
      primary: token("--primary"),
      primaryForeground: token("--primary-foreground"),
    };
    return buildQuestionSvg({
      question: questionText,
      options,
      labels,
      selectedOption: selectedAnswer ?? picked,
      numericLabels,
      palette,
    });
  };
  const downloadQuestion = () => {
    try {
      const svg = makeQuestionSvg();
      if (!svg || !questionText) return;
      downloadBlob(questionSvgFileName(questionText), new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
      setDownloadError("");
      setDownloadStatus("");
    } catch {
      setDownloadError("SVG डाउनलोड नहीं हुआ। फिर कोशिश करें।");
      setDownloadStatus("");
    }
  };
  const saveQuestionToObsidian = async () => {
    try {
      const svg = makeQuestionSvg();
      if (!svg || !questionText) return;
      const noteName = await saveQuestionToObsidianVault(questionText, svg, obsidianNoteTitle, questionKey);
      setDownloadError("");
      setDownloadStatus(`Vault me seedha save ho gaya: ${noteName}`);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setDownloadError("");
        setDownloadStatus("Vault folder select nahi kiya gaya.");
        return;
      }
      setDownloadError(error instanceof Error ? error.message : "Question Vault me save nahi hua. Dobara try karein.");
      setDownloadStatus("");
    }
  };
  const chooseVault = async () => {
    try {
      const vaultName = await chooseObsidianVault();
      setDownloadError("");
      setDownloadStatus(`Obsidian Vault select ho gaya: ${vaultName}`);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setDownloadError("");
        setDownloadStatus("Vault folder select nahi kiya gaya.");
        return;
      }
      setDownloadError(error instanceof Error ? error.message : "Vault folder select nahi hua. Dobara try karein.");
      setDownloadStatus("");
    }
  };
  const showQuestionDownload = Boolean(questionText?.trim() && options.length > 0);
  const questionDownloadControl = showQuestionDownload ? (
    <div className="flex items-center gap-1">
      <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Download question as SVG" title="Question ko SVG mein download karein" onClick={downloadQuestion}>
        <Download className="size-4" />
      </Button>
      {saveToObsidian && (
        <>
          <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Save question to Obsidian" title="Question ko seedha Vault me save karein" onClick={() => void saveQuestionToObsidian()}>
            <Save className="size-4" />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Change Obsidian note" title={`Current note: ${obsidianNoteTitle}`}>
                <FileText className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" align="end" className="w-72 space-y-3">
              <label htmlFor="obsidian-note-title" className="text-sm font-medium">Obsidian note</label>
              <Input
                id="obsidian-note-title"
                aria-label="Obsidian note name"
                value={obsidianNoteTitle}
                maxLength={100}
                onChange={(event) => setObsidianNoteTitle(event.target.value)}
                className="h-9"
              />
            </PopoverContent>
          </Popover>
          <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Choose Obsidian Vault" title="Obsidian Vault folder choose karein" onClick={() => void chooseVault()}>
            <FolderOpen className="size-4" />
          </Button>
        </>
      )}
    </div>
  ) : null;
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const target = event.target;
      if (!keyboardEnabled || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.isComposing || disabled || answered.current) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (target instanceof Element && target.closest('input,textarea,select,[contenteditable="true"],[role="dialog"],[role="alertdialog"]')) return;
      const answer = quizAnswerForKey(event);
      if (!answer || !options.includes(answer)) return;
      event.preventDefault(); choose(answer);
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [options, disabled, questionKey, onSend, keyboardEnabled]);

  return (
    <div className="space-y-2 border-t border-border pt-3" role="group" aria-label="Quiz answer">
      {options.length > 0 && (
        <div className={`grid gap-2 ${Object.keys(labels).length ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
          {options.map((o) => {
            const active = (selectedAnswer ?? picked) === o;
            return (
              <Button
                key={o}
                type="button"
                variant="outline"
                role="checkbox"
                aria-label={`Answer ${o}${labels[o] ? `: ${labels[o]}` : ""}`}
                aria-keyshortcuts={String(['A','B','C','D'].indexOf(o) + 1)}
                title={`Answer ${o} · ${['A','B','C','D'].indexOf(o) + 1}`}
                aria-checked={active}
                 disabled={disabled || !!picked || !!selectedAnswer}
                aria-disabled={disabled || !!picked}
                onClick={() => choose(o)}
                className={`h-auto min-h-10 w-full min-w-0 items-start justify-start whitespace-normal text-left select-none gap-2.5 rounded-lg border px-3 py-2 text-sm leading-snug transition-colors ${
                  active
                    ? "border-primary/60 bg-primary/10 text-primary hover:bg-primary/10 ring-1 ring-primary/15"
                    : picked
                      ? "border-border bg-card text-muted-foreground"
                      : "border-border bg-background hover:border-primary/40 hover:bg-primary/5"
                }`}
              >
                <input type="checkbox" className="pointer-events-none mt-0.5 size-4 shrink-0 accent-primary" checked={active} tabIndex={-1} readOnly aria-hidden="true" />
                <span className="w-6 shrink-0 font-semibold text-muted-foreground">{numericLabels ? ['A', 'B', 'C', 'D'].indexOf(o) + 1 : labels[o] ? `(${o})` : o}</span>
                {labels[o] && <span className="assistant-answer min-w-0 flex-1 break-words text-[1.05em] font-normal text-foreground [overflow-wrap:anywhere] [&_p]:m-0 [&_p]:leading-relaxed"><MessageResponse>{normalizeMath(labels[o])}</MessageResponse></span>}
              </Button>
            );
          })}
        </div>
      )}
      {answersOnly && timed && options.length > 0 && (showQuestionDownload || (limit > 0 && !picked && !selectedAnswer)) && (
        <div className="flex items-center gap-2">
          {limit > 0 && !picked && !selectedAnswer && <span className={`inline-flex items-center gap-1 text-xs tabular-nums ${left <= 5 ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite"><Timer className="size-3.5" /> {left}s</span>}
          {questionDownloadControl}
          {limit > 0 && !picked && !selectedAnswer && <Button disabled={disabled} size="sm" variant="ghost" className="ml-auto h-8 gap-1.5 px-2 text-xs text-muted-foreground" onClick={() => command("skip")}><SkipForward className="size-3.5" />Skip</Button>}
        </div>
      )}
      {!answersOnly && <div className="flex flex-wrap items-center gap-1">
        {limit > 0 && options.length > 0 && !picked && (
          <span className={`mr-2 inline-flex items-center gap-1 text-xs tabular-nums ${left <= 5 ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite"><Timer className="size-3.5" /> {left}s</span>
        )}
        <Button disabled={disabled} size="sm" variant="ghost" className="h-8 gap-1.5 px-2 text-xs text-primary" onClick={() => command("hint")}><Lightbulb className="size-3.5" />Hint</Button>
        <Button disabled={disabled} size="sm" variant="ghost" className="h-8 gap-1.5 px-2 text-xs text-muted-foreground" onClick={() => command("skip")}><SkipForward className="size-3.5" />Skip</Button>
        {questionDownloadControl}
        {onChatHidden && <label className="inline-flex min-h-8 items-center gap-2 px-2 text-xs text-muted-foreground"><Switch checked={chatHidden} onCheckedChange={onChatHidden} aria-label="Hide Chat Widget" /><span>Hide Chat Widget</span></label>}
        <Button disabled={disabled} size="sm" variant="ghost" className="ml-auto h-8 gap-1.5 px-2 text-xs text-muted-foreground" onClick={() => command("stop quiz")}><Square className="size-3" />Stop quiz</Button>
      </div>}
      {downloadError && <p role="alert" className="text-xs text-destructive">{downloadError}{downloadError === VAULT_FRAME_MESSAGE && <> <a href={window.location.href} target="_blank" rel="noopener noreferrer" className="underline">Naye tab me kholein</a></>}</p>}
      {downloadStatus && <p role="status" className="text-xs text-muted-foreground">{downloadStatus}</p>}
    </div>
  );
}
