import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  CheckCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import { Button } from "@/components/ui/button";
import { bn, bnCurrency, bnMonth, currentMonth, monthOptions } from "@/lib/bn";
import {
  bulkMarkCategoryPaid,
  listFeesData,
  toggleFeeStatus,
} from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/fees_/entry")({
  component: FeeEntryRoute,
});

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function FeeEntryRoute() {
  return (
    <RequireAdmin>
      <FeeEntryPage />
    </RequireAdmin>
  );
}

function OverallStatusBadge({ status }) {
  if (status === "paid") {
    return (
      <span className="inline-flex shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
        পরিশোধিত
      </span>
    );
  }
  if (status === "partial") {
    return (
      <span className="inline-flex shrink-0 rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-700">
        আংশিক
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700">
      বাকি
    </span>
  );
}

function FeeEntryPage() {
  const fetchFees = useServerFn(listFeesData);
  const toggleStatus = useServerFn(toggleFeeStatus);
  const markAllPaid = useServerFn(bulkMarkCategoryPaid);

  const [month, setMonth] = useState(currentMonth());
  const [students, setStudents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  const [bulkCategoryId, setBulkCategoryId] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [busyCells, setBusyCells] = useState(() => new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchFees({ data: { month } });
      const loadedStudents = data?.students ?? [];
      const loadedCategories = data?.categories ?? [];
      setStudents(loadedStudents);
      setCategories(loadedCategories);
      setRecords(data?.records ?? []);
      setBulkCategoryId((cur) => {
        if (cur && loadedCategories.some((c) => c.id === cur)) return cur;
        return loadedCategories[0]?.id || "";
      });
    } catch (err) {
      toast.error(err?.message || "ফি এন্ট্রি তথ্য লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [month, fetchFees]);

  useEffect(() => {
    load();
  }, [load]);

  // Fast lookup: "studentId:categoryId" -> FeeRecord
  const recordMap = useMemo(() => {
    const map = new Map();
    for (const rec of records) {
      const key = `${rec.student_id}:${rec.category_id}`;
      if (!map.has(key)) map.set(key, rec);
    }
    return map;
  }, [records]);

  const rows = useMemo(() => {
    return students.map((student) => {
      let paidTotal = 0;
      let dueTotal = 0;
      let paidCells = 0;

      const cells = categories.map((cat) => {
        const key = `${student.id}:${cat.id}`;
        const rec = recordMap.get(key);
        const amount = rec ? Number(rec.amount || 0) : Number(cat.default_amount || 0);
        const status = rec?.status === "paid" ? "paid" : "due";
        if (status === "paid") {
          paidTotal += amount;
          paidCells += 1;
        } else {
          dueTotal += amount;
        }
        return { key, category: cat, record: rec, amount, status };
      });

      const overallStatus =
        categories.length > 0 && paidCells === categories.length
          ? "paid"
          : paidCells > 0
            ? "partial"
            : "due";

      return { student, cells, paidTotal, dueTotal, overallStatus };
    });
  }, [students, categories, recordMap]);

  const summary = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        acc.collected += row.paidTotal;
        acc.due += row.dueTotal;
        return acc;
      },
      { collected: 0, due: 0, studentCount: students.length }
    );
  }, [rows, students.length]);

  async function handleToggleCell(studentId, categoryId, currentStatus) {
    const cellKey = `${studentId}:${categoryId}`;
    const nextStatus = currentStatus === "paid" ? "due" : "paid";
    setBusyCells((cur) => new Set(cur).add(cellKey));
    try {
      const res = await toggleStatus({
        data: {
          student_id: studentId,
          category_id: categoryId,
          month,
          status: nextStatus,
        },
      });
      if (res?.record) {
        setRecords((cur) => {
          const exists = cur.some((r) => r.id === res.record.id);
          if (exists) {
            return cur.map((r) => (r.id === res.record.id ? res.record : r));
          }
          return [res.record, ...cur];
        });
      } else {
        await load();
      }
      toast.success(nextStatus === "paid" ? "Paid হিসেবে চিহ্নিত হয়েছে" : "Due হিসেবে চিহ্নিত হয়েছে");
    } catch (err) {
      toast.error(err?.message || "আপডেট করা যায়নি।");
    } finally {
      setBusyCells((cur) => {
        const next = new Set(cur);
        next.delete(cellKey);
        return next;
      });
    }
  }

  async function handleBulkPaid() {
    if (!bulkCategoryId || students.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await markAllPaid({
        data: {
          category_id: bulkCategoryId,
          month,
        },
      });
      const changed = Number(res?.updatedCount ?? 0) + Number(res?.createdCount ?? 0);
      const catName = categories.find((c) => c.id === bulkCategoryId)?.name || "বিভাগ";
      toast.success(`${catName}: সবাইকে Paid চিহ্নিত করা হয়েছে (${bn(changed)}টি আপডেট)`);
      await load();
    } catch (err) {
      toast.error(err?.message || "বাল্ক আপডেট করা যায়নি।");
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="মাসিক ফি এন্ট্রি"
        subtitle={`${bnMonth(month)} (${month}) এর ফি আদায় ও বকেয়া পরিচালনা করুন।`}
        action={
          <div className="flex flex-wrap items-center gap-2">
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
            <Link
              to="/fees"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="h-4 w-4" />
              ফি পাতা
            </Link>
          </div>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="card-soft flex items-center gap-3 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">মোট আদায়</p>
            <p className="mt-0.5 font-display text-xl text-emerald-700">
              {bnCurrency(summary.collected)}
            </p>
          </div>
        </div>

        <div className="card-soft flex items-center gap-3 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-700">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">মোট বাকি</p>
            <p className="mt-0.5 font-display text-xl text-amber-700">
              {bnCurrency(summary.due)}
            </p>
          </div>
        </div>

        <div className="card-soft flex items-center gap-3 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-muted-foreground">মোট শিক্ষার্থী</p>
            <p className="mt-0.5 font-display text-xl text-foreground">
              {bn(summary.studentCount)} জন
            </p>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {students.length > 0 && categories.length > 0 && (
        <div className="card-soft flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
            <Wallet className="h-4 w-4 text-primary" />
            <span className="font-medium">বাল্ক অ্যাকশন:</span>
            <select
              value={bulkCategoryId}
              onChange={(event) => setBulkCategoryId(event.target.value)}
              aria-label="বাল্ক অ্যাকশনের জন্য ফি বিভাগ নির্বাচন"
              className={selectClass}
              disabled={bulkBusy}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({bnCurrency(cat.default_amount || 0)})
                </option>
              ))}
            </select>
          </div>

          <Button
            type="button"
            disabled={bulkBusy || !bulkCategoryId}
            onClick={handleBulkPaid}
            className="h-10 gap-2 rounded-xl"
          >
            {bulkBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCheck className="h-4 w-4" />
            )}
            সবাইকে Paid চিহ্নিত করুন
          </Button>
        </div>
      )}

      {/* Matrix Table / Mobile Cards */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : students.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <p className="text-sm font-medium text-foreground">
            কোনো শিক্ষার্থী নেই। আগে শিক্ষার্থী যোগ করুন।
          </p>
          <Link
            to="/students/new"
            className="mt-4 inline-flex items-center rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            নতুন শিক্ষার্থী যোগ করুন
          </Link>
        </div>
      ) : categories.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <p className="text-sm font-medium text-foreground">
            কোনো ফি বিভাগ নেই। আগে ফি বিভাগ তৈরি করুন।
          </p>
          <Link
            to="/fees/categories"
            className="mt-4 inline-flex items-center rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            ফি বিভাগ যোগ করুন
          </Link>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="card-soft hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border/70 bg-secondary/50 text-xs text-secondary-foreground">
                  <tr>
                    <th className="sticky left-0 z-10 bg-secondary/95 px-4 py-3.5 font-medium">
                      শিক্ষার্থীর নাম
                    </th>
                    <th className="px-3.5 py-3.5 font-medium">ক্লাস</th>
                    {categories.map((cat) => (
                      <th key={cat.id} className="whitespace-nowrap px-3.5 py-3.5 text-center font-medium">
                        {cat.name}
                      </th>
                    ))}
                    <th className="whitespace-nowrap px-3.5 py-3.5 text-right font-medium">
                      মোট বাকি
                    </th>
                    <th className="px-4 py-3.5 text-center font-medium">অবস্থা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rows.map(({ student, cells, dueTotal, overallStatus }) => (
                    <tr key={student.id} className="transition-colors hover:bg-muted/25">
                      <td className="sticky left-0 z-10 bg-card px-4 py-3 font-medium text-foreground">
                        {student.name}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-xs text-muted-foreground">
                        {student.class_name}
                      </td>
                      {cells.map((cell) => {
                        const isBusy = busyCells.has(cell.key) || bulkBusy;
                        return (
                          <td key={cell.key} className="px-3 py-3 text-center">
                            <div className="inline-flex flex-col items-center gap-1">
                              <span className="text-xs font-medium text-foreground">
                                {bnCurrency(cell.amount)}
                              </span>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleToggleCell(student.id, cell.category.id, cell.status)
                                }
                                className={`inline-flex min-w-[60px] items-center justify-center rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                                  cell.status === "paid"
                                    ? "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25"
                                    : "bg-amber-500/15 text-amber-700 hover:bg-amber-500/25"
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : cell.status === "paid" ? (
                                  "Paid"
                                ) : (
                                  "Due"
                                )}
                              </button>
                            </div>
                          </td>
                        );
                      })}
                      <td className="whitespace-nowrap px-3.5 py-3 text-right text-sm font-semibold text-foreground">
                        {bnCurrency(dueTotal)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <OverallStatusBadge status={overallStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {rows.map(({ student, cells, dueTotal, overallStatus }) => (
              <div key={student.id} className="card-soft space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{student.name}</p>
                    <p className="text-xs text-muted-foreground">{student.class_name}</p>
                  </div>
                  <OverallStatusBadge status={overallStatus} />
                </div>

                <div className="divide-y divide-border/60 rounded-2xl border border-border/60 bg-muted/20">
                  {cells.map((cell) => {
                    const isBusy = busyCells.has(cell.key) || bulkBusy;
                    return (
                      <div
                        key={cell.key}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-foreground">{cell.category.name}</p>
                          <p className="text-muted-foreground">{bnCurrency(cell.amount)}</p>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleToggleCell(student.id, cell.category.id, cell.status)
                          }
                          className={`inline-flex min-w-[68px] items-center justify-center rounded-full px-3 py-1 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                            cell.status === "paid"
                              ? "bg-emerald-500/15 text-emerald-700"
                              : "bg-amber-500/15 text-amber-700"
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : cell.status === "paid" ? (
                            "Paid"
                          ) : (
                            "Due"
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">মোট বাকি</span>
                  <span className="font-semibold text-foreground">{bnCurrency(dueTotal)}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
