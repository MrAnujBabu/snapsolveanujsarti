import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { ArrowLeft, Copy, Search } from "@/components/attached-svg-icons";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FAILURE_LABEL, type ReadMode } from "@/lib/crawl4ai/read-outcome";
import { clearReaderLog, MODE_LABEL, READER_LABEL, READER_LOG_EVENT, readLog, reportText, summarize, type LoggedRead } from "@/lib/reader-log";

export const Route = createFileRoute("/reader-report")({
  head: () => ({
    meta: [
      { title: "Reader report — SnapSolve" },
      { name: "description", content: "See how reliably SnapSolve opens web pages in Web research, Chat and Voice: reader used, pages read and why a page failed." },
      { property: "og:title", content: "Reader report — SnapSolve" },
      { property: "og:description", content: "Per-mode web page reading reliability: direct, browser reader, web archive or failed, with reasons." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReaderReport,
});

type ModeFilter = "all" | ReadMode;
const MODES = Object.keys(MODE_LABEL) as ReadMode[];
const FILTERS: { value: ModeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "web_research", label: "Web research" },
  { value: "chat", label: "Chat" },
  { value: "voice", label: "Voice" },
];

function ReaderReport() {
  const [rows, setRows] = useState<LoggedRead[]>([]);
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const load = () => setRows(readLog());
    load();
    window.addEventListener(READER_LOG_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(READER_LOG_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, []);

  const successCount = rows.reduce((total, row) => total + (row.ok ? 1 : 0), 0);
  const failureCount = rows.length - successCount;
  const pagesRead = rows.reduce((total, row) => total + (row.ok && Number.isFinite(row.pages) ? row.pages : 0), 0);
  const successRate = rows.length ? `${Math.round((successCount / rows.length) * 100)}%` : "—";
  const filteredRows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return rows
      .filter((row) => modeFilter === "all" || row.mode === modeFilter)
      .filter((row) => {
        if (!needle) return true;
        const reason = row.reason ? FAILURE_LABEL[row.reason] ?? row.reason : "";
        return [row.url, row.site, MODE_LABEL[row.mode] ?? row.mode, READER_LABEL[row.reader] ?? row.reader, reason, row.detail ?? ""]
          .join(" ")
          .toLocaleLowerCase()
          .includes(needle);
      })
      .sort((a, b) => b.at - a.at);
  }, [rows, modeFilter, search]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(rows));
      toast.success("Report copied.");
    } catch {
      toast.error("Copy failed — select the text instead.");
    }
  };

  const clear = () => {
    clearReaderLog();
    toast.success("Report cleared.");
  };

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-6 sm:px-6 md:py-8">
      <Link to="/research" className="inline-flex items-center gap-1 text-sm text-primary"><ArrowLeft className="size-4" /> Web Research</Link>
      <header className="mt-6 flex flex-col gap-5 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl border-l-4 border-chart-3 pl-4">
          <p className="text-xs font-medium text-chart-3">Reading reliability</p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Reader report</h1>
          <p className="mt-2 text-sm text-muted-foreground">Page reads saved on this device across Web research, Chat and Voice.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void copy()} disabled={!rows.length}><Copy className="size-4" />Copy report</Button>
          <Button variant="ghost" size="icon" onClick={clear} disabled={!rows.length} aria-label="Clear report" title="Clear report"><Trash2 className="size-4" /></Button>
        </div>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Summary">
        <Stat label="Reads logged" value={rows.length.toLocaleString("en-IN")} tone="text-chart-3" />
        <Stat label="Success rate" value={successRate} tone="text-primary" />
        <Stat label="Pages read" value={pagesRead.toLocaleString("en-IN")} tone="text-foreground" />
        <Stat label="Not opened" value={failureCount.toLocaleString("en-IN")} tone="text-destructive" />
      </section>

      <section className="mt-8" aria-labelledby="report-modes">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 id="report-modes" className="font-display text-xl font-semibold">By mode</h2>
          <p className="text-xs text-muted-foreground">{rows.length.toLocaleString("en-IN")} total reads</p>
        </div>
        <div className="rounded-lg border bg-card">
          <Table className="min-w-[560px]">
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Mode</TableHead>
                <TableHead className="text-right">Reads</TableHead>
                <TableHead>Opened</TableHead>
                <TableHead className="text-right">Pages</TableHead>
                <TableHead className="text-right">Failed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {MODES.map((mode) => {
                const summary = summarize(rows, mode);
                const opened = summary.reads ? `${summary.ok}/${summary.reads} · ${Math.round((summary.ok / summary.reads) * 100)}%` : "—";
                return (
                  <TableRow key={mode}>
                    <TableCell className="font-medium">{MODE_LABEL[mode]}</TableCell>
                    <TableCell className="text-right tabular-nums">{summary.reads.toLocaleString("en-IN")}</TableCell>
                    <TableCell className="tabular-nums">{opened}</TableCell>
                    <TableCell className="text-right tabular-nums">{summary.pages.toLocaleString("en-IN")}</TableCell>
                    <TableCell className="text-right tabular-nums">{(summary.reads - summary.ok).toLocaleString("en-IN")}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="report-activity">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="report-activity" className="font-display text-xl font-semibold">Recent reads</h2>
            <p className="mt-1 text-xs text-muted-foreground">Newest first</p>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search pages or errors" aria-label="Search reads" className="pl-9" />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter by mode">
          {FILTERS.map((filter) => (
            <Button key={filter.value} type="button" size="sm" variant={modeFilter === filter.value ? "default" : "outline"} aria-pressed={modeFilter === filter.value} onClick={() => setModeFilter(filter.value)}>
              {filter.label}
            </Button>
          ))}
        </div>

        {filteredRows.length ? (
          <div className="mt-3 rounded-lg border bg-card">
            <Table className="min-w-[760px]">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-[34%]">Page</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Reader</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Opened</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row, index) => (
                  <TableRow key={`${row.run}-${row.at}-${index}`}>
                    <TableCell className="max-w-[22rem]">
                      <a href={row.url} target="_blank" rel="noopener noreferrer" title={row.url} className="inline-flex max-w-full items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
                        <span className="truncate">{siteLabel(row)}</span><ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                      </a>
                      <span className="block truncate text-xs text-muted-foreground">{row.url}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{MODE_LABEL[row.mode] ?? row.mode}</TableCell>
                    <TableCell className="whitespace-nowrap">{READER_LABEL[row.reader] ?? row.reader}</TableCell>
                    <TableCell>
                      <Badge variant={row.ok ? "secondary" : "destructive"}>{row.ok ? "Opened" : "Failed"}</Badge>
                      <p className="mt-1 max-w-[15rem] whitespace-normal text-xs text-muted-foreground">{rowDetail(row)}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{openedAt(row.at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="mt-3 rounded-lg border border-dashed p-8 text-center">
            <p className="font-medium">{rows.length ? "No reads match these filters." : "No page reads recorded yet."}</p>
            {!rows.length && <p className="mt-1 text-sm text-muted-foreground">Web research, Chat and Voice reads will appear here.</p>}
          </div>
        )}
      </section>
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-2 font-display text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

function siteLabel(row: LoggedRead) {
  if (row.site) return row.site;
  try {
    return new URL(row.url).hostname.replace(/^www\./, "");
  } catch {
    return row.url;
  }
}

function rowDetail(row: LoggedRead) {
  if (row.ok) return `${row.pages} page${row.pages === 1 ? "" : "s"} · ${row.words.toLocaleString("en-IN")} words`;
  const reason = FAILURE_LABEL[row.reason ?? "other"] ?? FAILURE_LABEL.other;
  return `${reason}${row.detail ? ` · ${row.detail}` : ""}`;
}

function openedAt(value: number) {
  return Number.isFinite(value)
    ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "—";
}
