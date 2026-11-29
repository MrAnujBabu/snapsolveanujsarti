import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, Copy, Search, Trash2 } from "lucide-react";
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
  const pagesRead = rows.reduce((total, row) => total + (row.ok && Number.isFinit(row.pages) ? row.pages : 0), 0);
  const successRate = rows.length ? `${Math.round((successCount / rows.length) * 100)}%` : "—";
  const filteredRows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return rows
      .filter((row) => modeFilter === "all" || row.mode === modeFilter)
      .filter((row) => {
        if (!needle) return true;
        const reason = row.reason ? FAILURE_LABEL[row.reason] ?? row.reason : "";
        return [row.url, row.site, MODE_LABEL[row.mode] ?? row.mode, READER_LABEL[row.reader] ?? row.reader, reason, row.detail ?? ""]
          