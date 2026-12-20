import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Loader2,
  MessageSquare,
  Phone,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import { Button } from "@/components/ui/button";
import { bn, bnCurrency, bnMonth, currentMonth, monthOptions } from "@/lib/bn";
import { listFeesData } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/reports_/dues")({
  component: DuesReportRoute,
});

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function DuesReportRoute() {
  return (
    <RequireAdmin>
      <DuesReportPage />
    </RequireAdmin>
  );
}

function DuesReportPage() {
  const fetchFees = useServerFn(listFeesData);
  const [month, setMonth] = useState(currentMonth());
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [categories, setCategories] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchFees({ data: { month } });
      setRecords(data?.records ?? []);
      setStudents(data?.students ?? []);
      setCategories(data?.categories ?? []);
    } catch (err) {
      toast.error(err?.message || "বকেয়া রিপোর্ট লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [month, fetchFees]);

  useEffect(() => {
    load();
  }, [load]);

  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const enrichedRows = useMemo(() => {
    return records.map((rec) => {
      const student = studentMap.get(rec.student_id);
      const category = categoryMap.get(rec.category_id);
      const amount = Number(rec.amount || 0);
      const isPaid = rec.status === "paid";
      return {
        id: rec.id,
        studentId: rec.student_id,
        studentName: student?.name || "শিক্ষার্থী",
        className: student?.class_name || "—",
        parentPhone: student?.parent_phone || "",
        categoryName: category?.name || "ফি",
        amount,
        amountDue: isPaid ? 0 : amount,
        status: isPaid ? "paid" : "due",
      };
    });
  }, [records, studentMap, categoryMap]);

  const visibleRows = useMemo(() => {
    if (statusFilter === "due") return enrichedRows.filter((r) => r.status === "due");
    if (statusFilter === "paid") return enrichedRows.filter((r) => r.status === "paid");
    return enrichedRows;
  }, [enrichedRows, statusFilter]);

  const summary = useMemo(() => {
    let totalDue = 0;
    const dueStudentIds = new Set();
    for (const row of enrichedRows) {
      if (row.status === "due") {
        totalDue += row.amount;
        if (row.studentId) dueStudentIds.add(row.studentId);
      }
    }
    return {
      totalDue,
      dueStudents: dueStudentIds.size,
      visibleCount: visibleRows.length,
    };
  }, [enrichedRows, visibleRows.length]);

  function handleExportCsv() {
    if (visibleRows.length === 0) {
      toast.error("ডাউনলোড করার মতো কোনো তথ্য নেই।");
      return;
    }
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = "শিক্ষার্থীর নাম,ক্লাস,বিভাগ,বকেয়া পরিমাণ,অভিভাবকের ফোন,অবস্থা";
    const lines = visibleRows.map((row) =>
      [
        esc(row.studentName),
        esc(row.className),
        esc(row.categoryName),
        row.amountDue,
        esc(row.parentPhone),
        esc(row.status === "paid" ? "পরিশোধিত" : "বাকি"),
      ].join(",")
    );
    const csv = "\uFEFF" + [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dues-report-${month}-${statusFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("CSV রিপোর্ট ডাউনলোড হয়েছে");
  }

  function handleSmsPlaceholder() {
    toast.info("শীঘ্রই আসছে", {
      description: "SMS নোটিফিকেশন সুবিধা পরবর্তী আপডেটে যুক্ত হবে।",
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="বকেয়া রিপোর্ট"
        subtitle={`${bnMonth(month)} (${month}) মাসের ফি বকেয়া ও পরিশোধের বিস্তারিত তালিকা।`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/reports"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="h-4 w-4" />
              রিপোর্ট পাতা
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={handleSmsPlaceholder}
              className="h-10 gap-1.5 rounded-xl"
            >
              <MessageSquare className="h-4 w-4 text-primary" />
              SMS পাঠান
            </Button>
            <Button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || visibleRows.length === 0}
              className="h-10 gap-1.5 rounded-xl"
            >
              <Download className="h-4 w-4" />
              CSV ডাউনলোড করুন
            </Button>
          </div>
        }
      />

      {/* Controls: Month Selector & Filter */}
      <div className="card-soft flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">মাস:</span>
            <select
              className={selectClass}
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              aria-label="মাস নির্বাচন করুন"
            >
              {monthOptions(18).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({option.value})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">ফিল্টার:</span>
            <select
              className={selectClass}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="অবস্থা অনুযায়ী ফিল্টার"
            >
              <option value="all">সকল</option>
              <option value="due">শুধুমাত্র বাকি</option>
              <option value="paid">শুধুমাত্র পরিশোধিত</option>
            </select>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          প্রদর্শিত রেকর্ড: <strong className="text-foreground">{bn(summary.visibleCount)} টি</strong>
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        <div className="card-soft flex items-center gap-3.5 border-red-200/80 bg-red-50/60 p-4 dark:border-red-900/50 dark:bg-red-950/25">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-500/15 text-red-700 dark:text-red-400">
            <AlertCircle className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">মোট বকেয়া টাকা</p>
            <p className="mt-0.5 font-display text-2xl text-red-700 dark:text-red-400">
              {bnCurrency(summary.totalDue)}
            </p>
          </div>
        </div>

        <div className="card-soft flex items-center gap-3.5 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">বকেয়া থাকা শিক্ষার্থী</p>
            <p className="mt-0.5 font-display text-2xl text-foreground">
              {bn(summary.dueStudents)} জন
            </p>
          </div>
        </div>
      </div>

      {/* Table / Mobile Cards */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : enrichedRows.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Wallet className="h-6 w-6" strokeWidth={1.7} />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">
            {bnMonth(month)} মাসের কোনো ফি রেকর্ড নেই
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            মাসিক ফি এন্ট্রি পেজ থেকে শিক্ষার্থীদের ফি যোগ করুন।
          </p>
          <Link
            to="/fees/entry"
            className="mt-5 inline-flex items-center rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
          >
            মাসিক ফি এন্ট্রি করুন
          </Link>
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="card-soft px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">
            নির্বাচিত ফিল্টারে কোনো রেকর্ড পাওয়া যায়নি
          </p>
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className="mt-4 inline-flex items-center rounded-xl border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
          >
            সব রেকর্ড দেখুন
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="card-soft hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border/70 bg-secondary/60 text-xs text-secondary-foreground">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">শিক্ষার্থীর নাম</th>
                    <th className="px-4 py-3.5 font-medium">ক্লাস</th>
                    <th className="px-4 py-3.5 font-medium">বিভাগ</th>
                    <th className="px-4 py-3.5 text-right font-medium">বকেয়া পরিমাণ</th>
                    <th className="px-5 py-3.5 font-medium">অভিভাবকের ফোন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {visibleRows.map((row) => {
                    const isPaid = row.status === "paid";
                    return (
                      <tr
                        key={row.id}
                        className={
                          isPaid
                            ? "bg-emerald-50/70 transition-colors hover:bg-emerald-50 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/40"
                            : "bg-red-50/70 transition-colors hover:bg-red-50 dark:bg-red-950/25 dark:hover:bg-red-950/40"
                        }
                      >
                        <td className="px-5 py-3.5 font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{row.studentName}</span>
                            <span
                              className={
                                isPaid
                                  ? "rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400"
                                  : "rounded-full bg-red-600/15 px-2 py-0.5 text-[10px] font-medium text-red-700 dark:text-red-400"
                              }
                            >
                              {isPaid ? "পরিশোধিত" : "বাকি"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-muted-foreground">{row.className}</td>
                        <td className="px-4 py-3.5 text-muted-foreground">{row.categoryName}</td>
                        <td
                          className={
                            isPaid
                              ? "px-4 py-3.5 text-right font-semibold text-emerald-700 dark:text-emerald-400"
                              : "px-4 py-3.5 text-right font-semibold text-red-700 dark:text-red-400"
                          }
                        >
                          {bnCurrency(row.amountDue)}
                        </td>
                        <td className="px-5 py-3.5 text-muted-foreground">
                          {row.parentPhone ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5" />
                              {row.parentPhone}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {visibleRows.map((row) => {
              const isPaid = row.status === "paid";
              return (
                <div
                  key={row.id}
                  className={
                    isPaid
                      ? "card-soft space-y-2 border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/25"
                      : "card-soft space-y-2 border-red-200/80 bg-red-50/70 p-4 dark:border-red-900/50 dark:bg-red-950/25"
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{row.studentName}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.className} · {row.categoryName}
                      </p>
                    </div>
                    <span
                      className={
                        isPaid
                          ? "rounded-full bg-emerald-600/15 px-2.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400"
                          : "rounded-full bg-red-600/15 px-2.5 py-0.5 text-[10px] font-medium text-red-700 dark:text-red-400"
                      }
                    >
                      {isPaid ? "পরিশোধিত" : "বাকি"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-border/50 pt-2 text-xs">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Phone className="h-3.5 w-3.5" />
                      {row.parentPhone || "ফোন নম্বর নেই"}
                    </span>
                    <span
                      className={
                        isPaid
                          ? "font-semibold text-emerald-700 dark:text-emerald-400"
                          : "font-semibold text-red-700 dark:text-red-400"
                      }
                    >
                      বকেয়া: {bnCurrency(row.amountDue)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
