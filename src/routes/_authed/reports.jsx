import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Download,
  FileBarChart,
  FileText,
  Info,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { bn, bnCurrency, bnMonth, currentMonth, monthOptions } from "@/lib/bn";
import { downloadBlob, generateMonthlyReportPdf } from "@/lib/pdf-report";
import { getReportsData, uploadAndSaveReport } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/reports")({
  component: ReportsRoute,
});

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function ReportsRoute() {
  return (
    <RequireAdmin>
      <ReportsPage />
    </RequireAdmin>
  );
}

function ReportsPage() {
  const fetchReports = useServerFn(getReportsData);
  const uploadReport = useServerFn(uploadAndSaveReport);

  const [month, setMonth] = useState(currentMonth());
  const [selectedStudentId, setSelectedStudentId] = useState(() => {
    if (typeof window === "undefined") return "all";
    return new URLSearchParams(window.location.search).get("studentId") || "all";
  });

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchReports({ data: { month } });
      setData(res);
      setSelectedStudentId((cur) => {
        if (cur === "all") return "all";
        const exists = (res?.studentReports ?? []).some((s) => s.id === cur);
        return exists ? cur : "all";
      });
    } catch (err) {
      toast.error(err?.message || "রিপোর্ট লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [month, fetchReports]);

  useEffect(() => {
    load();
  }, [load]);

  const studentReports = data?.studentReports ?? [];

  const targetReports = useMemo(() => {
    if (selectedStudentId === "all") return studentReports;
    return studentReports.filter((s) => s.id === selectedStudentId);
  }, [studentReports, selectedStudentId]);

  const previewReport = targetReports[0] || null;

  function downloadCsv() {
    const rows = data?.feeRows ?? [];
    if (rows.length === 0) {
      toast.error("ডাউনলোড করার মতো কোনো ফি রেকর্ড নেই।");
      return;
    }
    const header = "শিক্ষার্থী,ফি বিভাগ,মাস,পরিমাণ,অবস্থা";
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const body = rows.map((r) =>
      [
        esc(r.studentName),
        esc(r.categoryName),
        esc(r.month),
        r.amount,
        esc(r.status === "paid" ? "পরিশোধিত" : "বাকি"),
      ].join(",")
    );
    const csv = "\uFEFF" + [header, ...body].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    downloadBlob(blob, `report-${month}.csv`);
    toast.success("CSV রিপোর্ট ডাউনলোড হয়েছে");
  }

  async function handleGeneratePdf() {
    if (targetReports.length === 0) {
      toast.error("রিপোর্ট তৈরির জন্য কোনো শিক্ষার্থী নেই।");
      return;
    }

    setGenerating(true);
    try {
      const safeScope =
        selectedStudentId === "all" ? "all-students" : selectedStudentId.slice(0, 8);
      const fileName = `madrasacore-report-${month}-${safeScope}.pdf`;

      const { blob, base64 } = await generateMonthlyReportPdf({
        organizationName: data?.organization?.name || "মাদরাসা",
        month,
        studentReports: targetReports,
        fileName,
      });

      // Always download locally so the admin immediately gets the file
      downloadBlob(blob, fileName);

      // Upload to Base44 storage and save Reports record with file_url
      try {
        await uploadReport({
          data: {
            month,
            fileName,
            pdfBase64: base64,
          },
        });
        toast.success("PDF রিপোর্ট তৈরি ও সংরক্ষিত হয়েছে", {
          description: `${bnMonth(month)} — ${bn(targetReports.length)} জন শিক্ষার্থী`,
        });
        await load();
      } catch (uploadErr) {
        toast.warning("PDF ডাউনলোড হয়েছে, তবে স্টোরেজে সেভ করা যায়নি।", {
          description: uploadErr?.message || "আবার চেষ্টা করুন।",
        });
      }
    } catch (err) {
      toast.error(err?.message || "PDF রিপোর্ট তৈরি করা যায়নি।");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="রিপোর্ট"
        subtitle={`${bnMonth(month)} (${month}) মাসের ফি ও হিফজ সারসংক্ষেপ এবং PDF রিপোর্ট তৈরি।`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              className={selectClass}
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              aria-label="মাস নির্বাচন"
            >
              {monthOptions(18).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({option.value})
                </option>
              ))}
            </select>
            <Link
              to="/reports/dues"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-100/70"
            >
              বকেয়া রিপোর্ট
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={downloadCsv}
              disabled={!data || loading}
              className="h-10 gap-1.5 rounded-xl"
            >
              <Download className="h-4 w-4" />
              CSV ডাউনলোড
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="card-soft p-4">
              <p className="text-xs text-muted-foreground">মোট শিক্ষার্থী</p>
              <p className="mt-1.5 font-display text-xl text-foreground">
                {bn(data?.studentCount ?? 0)} জন
              </p>
            </div>
            <div className="card-soft p-4">
              <p className="text-xs text-muted-foreground">মোট আদায়</p>
              <p className="mt-1.5 font-display text-xl text-emerald-700">
                {bnCurrency(data?.summary?.paid ?? 0)}
              </p>
            </div>
            <div className="card-soft p-4">
              <p className="text-xs text-muted-foreground">মোট বাকি</p>
              <p className="mt-1.5 font-display text-xl text-amber-700">
                {bnCurrency(data?.summary?.due ?? 0)}
              </p>
            </div>
            <div className="card-soft p-4">
              <p className="text-xs text-muted-foreground">মুখস্থ পাড়া</p>
              <p className="mt-1.5 font-display text-xl text-primary">
                {bn(data?.summary?.memorizedCount ?? 0)} টি
              </p>
            </div>
          </div>

          {/* Monthly PDF Report Generator */}
          <div className="card-soft space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl text-foreground">
                  <FileText className="h-5 w-5 text-primary" />
                  মাসিক PDF রিপোর্ট তৈরি করুন
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  একজন শিক্ষার্থী অথবা সব শিক্ষার্থীর জন্য একসাথে মাসিক রিপোর্ট PDF হিসেবে তৈরি ও সংরক্ষণ করুন।
                </p>
              </div>
              <Button
                type="button"
                disabled={generating || targetReports.length === 0}
                onClick={handleGeneratePdf}
                className="h-10 gap-2 rounded-xl px-5"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    PDF তৈরি হচ্ছে...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    PDF রিপোর্ট জেনারেট করুন
                  </>
                )}
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="report-month">মাস (YYYY-MM)</Label>
                <select
                  id="report-month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className={`${selectClass} w-full`}
                  disabled={generating}
                >
                  {monthOptions(18).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.value})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="report-student">শিক্ষার্থী নির্বাচন</Label>
                <select
                  id="report-student"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className={`${selectClass} w-full`}
                  disabled={generating}
                >
                  <option value="all">সব শিক্ষার্থী ({bn(studentReports.length)} জন)</option>
                  {studentReports.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.class_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Preview Card */}
            {previewReport ? (
              <div className="rounded-2xl border border-border/80 bg-muted/20 p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    প্রিভিউ{selectedStudentId === "all" ? ` (১ / ${bn(targetReports.length)} জন)` : ""}
                  </span>
                  <span>{bnMonth(month)} ({month})</span>
                </div>

                <div className="rounded-xl border border-border/70 bg-card p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-3">
                    <div>
                      <p className="font-display text-lg text-primary">
                        {data?.organization?.name || "মাদরাসা"}
                      </p>
                      <p className="text-sm font-medium text-foreground">
                        {previewReport.name} · {previewReport.class_name}
                      </p>
                    </div>
                    <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                      {bnMonth(month)}
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border/60 p-3 text-xs space-y-1.5">
                      <p className="font-semibold text-foreground">ফি সারসংক্ষেপ</p>
                      {previewReport.fees.length === 0 ? (
                        <p className="text-muted-foreground">এই মাসে কোনো ফি রেকর্ড নেই।</p>
                      ) : (
                        previewReport.fees.map((f, idx) => (
                          <div key={`${f.categoryName}-${idx}`} className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">{f.categoryName}</span>
                            <span className={f.status === "paid" ? "font-medium text-emerald-700" : "font-medium text-red-700"}>
                              {bnCurrency(f.amount)} ({f.status === "paid" ? "পরিশোধিত" : "বাকি"})
                            </span>
                          </div>
                        ))
                      )}
                      <div className="flex justify-between border-t border-border/50 pt-1.5 font-semibold text-foreground">
                        <span>মোট বাকি</span>
                        <span>{bnCurrency(previewReport.feeTotals.due)}</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-border/60 p-3 text-xs space-y-1.5">
                      <p className="font-semibold text-foreground">হিফজ সারসংক্ষেপ</p>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">এ মাসে মুখস্থ</span>
                        <span className="font-medium text-primary">
                          {bn(previewReport.hifz.memorizedThisMonth)} প্যারা
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">মোট মুখস্থ</span>
                        <span className="font-medium text-emerald-700">
                          {bn(previewReport.hifz.totalMemorized)} / ৩০ প্যারা
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">রিভিশন প্রয়োজন</span>
                        <span className="font-medium text-amber-700">
                          {bn(previewReport.hifz.needsRevision)}টি
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="border-t border-border/60 pt-2.5 text-center text-[11px] text-muted-foreground">
                    এই রিপোর্টটি MadrasaCore দ্বারা তৈরি
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                রিপোর্ট তৈরি করতে আগে শিক্ষার্থী যোগ করুন।
              </p>
            )}

            <p className="flex items-start gap-2 rounded-xl bg-secondary/60 px-3.5 py-2.5 text-[11px] text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span>
                বাংলা ফন্ট ও যুক্তাক্ষর নিখুঁত রাখতে PDF-টি ব্রাউজারে HTML থেকে উচ্চ রেজুলেশনের ছবি (html2canvas + jsPDF) হিসেবে তৈরি করা হয়। তাই এটি প্রিন্টের জন্য নিখুঁত দেখাবে, তবে PDF-এর ভেতরের লেখা সরাসরি সিলেক্ট/সার্চ করা যাবে না।
              </span>
            </p>
          </div>

          {/* Category Breakdown & Saved PDF History */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card-soft p-5">
              <h2 className="font-display text-lg text-foreground">বিভাগভিত্তিক ফি সারসংক্ষেপ</h2>
              {(data?.byCategory ?? []).length === 0 ? (
                <p className="mt-4 text-xs text-muted-foreground">এই মাসে কোনো ফি রেকর্ড নেই।</p>
              ) : (
                <div className="mt-4 divide-y divide-border/60">
                  {data.byCategory.map((cat) => (
                    <div key={cat.name} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="font-medium text-foreground">{cat.name}</span>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-emerald-700">আদায়: {bnCurrency(cat.paid)}</span>
                        <span className="text-amber-700">বাকি: {bnCurrency(cat.due)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card-soft p-5">
              <h2 className="font-display text-lg text-foreground">তৈরি করা PDF রিপোর্টসমূহ</h2>
              {(data?.reports ?? []).length === 0 ? (
                <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                  <FileBarChart className="h-4 w-4" />
                  এখনো কোনো PDF রিপোর্ট তৈরি করা হয়নি।
                </div>
              ) : (
                <div className="mt-4 divide-y divide-border/60">
                  {data.reports.map((report) => (
                    <div key={report.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <span className="font-medium text-foreground">{bnMonth(report.month)}</span>
                        <p className="text-[11px] text-muted-foreground">
                          {report.generated_at
                            ? new Date(report.generated_at).toLocaleDateString("bn-BD", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : report.month}
                        </p>
                      </div>
                      {report.file_url ? (
                        <a
                          href={report.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF ডাউনলোড
                        </a>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">সংরক্ষিত</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
