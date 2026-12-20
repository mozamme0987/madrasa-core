import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  BookOpen,
  FileBarChart,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import NoOrganization from "@/components/NoOrganization";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOrg } from "@/lib/OrgContext";
import { bn } from "@/lib/bn";
import { listHifzData } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/hifz_/progress")({
  component: HifzProgressPage,
});

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

const PARAS = Array.from({ length: 30 }, (_, i) => i + 1);

function formatDateBn(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return date.toLocaleDateString("bn-BD", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(iso).slice(0, 10);
  }
}

function HifzProgressPage() {
  const { organization } = useOrg();
  const fetchHifz = useServerFn(listHifzData);

  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("studentId") || "";
  });

  const load = useCallback(async () => {
    if (!organization) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchHifz();
      const loadedStudents = data?.students ?? [];
      setStudents(loadedStudents);
      setRecords(data?.records ?? []);
      setSelectedStudentId((cur) => {
        if (cur && loadedStudents.some((s) => s.id === cur)) return cur;
        return loadedStudents[0]?.id || "";
      });
    } catch (err) {
      toast.error(err?.message || "হিফজ অগ্রগতি লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [organization, fetchHifz]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.class_name || "").toLowerCase().includes(q)
    );
  }, [students, query]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  // Records for selected student sorted newest first
  const studentRecords = useMemo(() => {
    if (!selectedStudentId) return [];
    return records
      .filter((r) => r.student_id === selectedStudentId)
      .sort((a, b) => {
        const da = new Date(a.recorded_at || a.created_date || 0).getTime();
        const db = new Date(b.recorded_at || b.created_date || 0).getTime();
        return db - da;
      });
  }, [records, selectedStudentId]);

  // Latest record status per para (1-30)
  const paraMap = useMemo(() => {
    const map = new Map();
    for (const rec of studentRecords) {
      const num = Number(rec.para_number);
      if (num >= 1 && num <= 30 && !map.has(num)) {
        map.set(num, rec);
      }
    }
    return map;
  }, [studentRecords]);

  const summary = useMemo(() => {
    let memorized = 0;
    let revision = 0;
    for (const para of PARAS) {
      const rec = paraMap.get(para);
      if (!rec) continue;
      if (rec.status === "memorized") memorized += 1;
      else if (rec.status === "needs_revision") revision += 1;
    }
    return {
      memorized,
      revision,
      percent: Math.round((memorized / 30) * 100),
    };
  }, [paraMap]);

  const recentEntries = useMemo(() => studentRecords.slice(0, 10), [studentRecords]);

  if (!organization) return <NoOrganization />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="হিফজ অগ্রগতি"
        subtitle="শিক্ষার্থীভিত্তিক ৩০ পারা মুখস্থ ও রিভিশনের ভিজ্যুয়াল চিত্র।"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/hifz"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="h-4 w-4" />
              হিফজ পাতা
            </Link>
            <Link
              to="/hifz/entry"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3.5 text-sm font-medium text-primary hover:bg-primary/10"
            >
              <Plus className="h-4 w-4" />
              নতুন এন্ট্রি
            </Link>
            {selectedStudentId && (
              <Link
                to="/reports"
                search={{ studentId: selectedStudentId }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-95"
              >
                <FileBarChart className="h-4 w-4" />
                রিপোর্ট জেনারেট করুন
              </Link>
            )}
          </div>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : students.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <BookOpen className="h-6 w-6" strokeWidth={1.7} />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">
            কোনো শিক্ষার্থী পাওয়া যায়নি
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            আগে শিক্ষার্থী যোগ করে হিফজ রেকর্ড শুরু করুন।
          </p>
        </div>
      ) : (
        <>
          {/* Student Selector */}
          <div className="card-soft grid gap-3 p-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prog-search">শিক্ষার্থী খুঁজুন</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="prog-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="নাম বা ক্লাস লিখুন..."
                  className="h-11 pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prog-student">শিক্ষার্থী নির্বাচন করুন</Label>
              <select
                id="prog-student"
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className={selectClass}
              >
                {filteredStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name} — {student.class_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary & 30-Para Visual Grid */}
          <div className="card-soft space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl text-foreground">
                  {selectedStudent?.name || "শিক্ষার্থী"}
                </h2>
                <p className="mt-0.5 text-sm font-medium text-primary">
                  {bn(summary.memorized)}/{bn(30)} প্যারা মুখস্থ, {bn(summary.revision)}টি রিভিশন প্রয়োজন
                </p>
              </div>
              <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                {bn(summary.percent)}% সম্পন্ন
              </span>
            </div>

            {/* Overall Progress Bar */}
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${summary.percent}%` }}
              />
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-500" />
                মুখস্থ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-amber-400" />
                রিভিশন প্রয়োজন
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-muted-foreground/25" />
                এখনো রেকর্ড হয়নি
              </span>
            </div>

            {/* Responsive 30-Para Grid */}
            <div
              className="grid grid-cols-5 gap-2 sm:grid-cols-6 sm:gap-2.5 md:grid-cols-10"
              role="list"
              aria-label="৩০ পারা অগ্রগতি গ্রিড"
            >
              {PARAS.map((para) => {
                const rec = paraMap.get(para);
                const status = rec?.status;
                const styleClass =
                  status === "memorized"
                    ? "border-emerald-500/40 bg-emerald-500 text-white shadow-sm"
                    : status === "needs_revision"
                      ? "border-amber-500/40 bg-amber-400 text-amber-950 shadow-sm"
                      : "border-border bg-muted/70 text-muted-foreground";
                const statusLabel =
                  status === "memorized"
                    ? "মুখস্থ"
                    : status === "needs_revision"
                      ? "রিভিশন প্রয়োজন"
                      : "এখনো রেকর্ড হয়নি";
                const tooltip = rec?.surah_name
                  ? `প্যারা ${bn(para)} — ${statusLabel} (${rec.surah_name})`
                  : `প্যারা ${bn(para)} — ${statusLabel}`;

                return (
                  <div
                    key={para}
                    role="listitem"
                    title={tooltip}
                    className={`flex aspect-square flex-col items-center justify-center rounded-xl border text-center transition-transform hover:scale-105 ${styleClass}`}
                  >
                    <span className="text-sm font-bold leading-none sm:text-base">
                      {bn(para)}
                    </span>
                    <span className="mt-0.5 text-[9px] font-medium opacity-90">
                      প্যারা
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Timeline of Recent Entries (Last 10) */}
          <div className="card-soft space-y-4 p-5 sm:p-6">
            <h3 className="font-display text-lg text-foreground">
              সাম্প্রতিক এন্ট্রি (সর্বশেষ {bn(10)}টি)
            </h3>

            {recentEntries.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                এই শিক্ষার্থীর এখনো কোনো হিফজ রেকর্ড নেই।
              </p>
            ) : (
              <ol className="relative ml-2 space-y-4 border-l-2 border-border/80 pl-5">
                {recentEntries.map((entry) => {
                  const memorized = entry.status === "memorized";
                  return (
                    <li key={entry.id} className="relative">
                      <span
                        className={`absolute -left-[27px] top-1 h-3.5 w-3.5 rounded-full border-2 border-card ${
                          memorized ? "bg-emerald-500" : "bg-amber-400"
                        }`}
                      />
                      <div className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-border/60 bg-muted/20 px-4 py-3">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            প্যারা {bn(entry.para_number)}
                            {entry.surah_name ? ` · ${entry.surah_name}` : ""}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatDateBn(entry.recorded_at || entry.created_date)}
                          </p>
                        </div>
                        <span
                          className={
                            memorized
                              ? "rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                              : "rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                          }
                        >
                          {memorized ? "মুখস্থ হয়েছে" : "রিভিশন প্রয়োজন"}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </>
      )}
    </div>
  );
}
