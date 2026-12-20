import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Plus, Tag, Wallet } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import FeeDialog from "@/components/fees/FeeDialog";
import { useOrg } from "@/lib/OrgContext";
import { bnCurrency, bnMonth, currentMonth, monthOptions } from "@/lib/bn";
import { friendlyError } from "@/lib/errors";
import { listFeesData, markFeePaid } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/fees")({
  component: FeesRoute,
});

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function FeesRoute() {
  return (
    <RequireAdmin>
      <FeesPage />
    </RequireAdmin>
  );
}

function FeesPage() {
  const { organization } = useOrg();
  const fetchFees = useServerFn(listFeesData);
  const payFee = useServerFn(markFeePaid);
  const [month, setMonth] = useState(currentMonth());
  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    if (!organization) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchFees({ data: { month } });
      setRecords(data?.records ?? []);
      setStudents(data?.students ?? []);
      setCategories(data?.categories ?? []);
    } catch (err) {
      toast.error(friendlyError(err, "ফি তথ্য লোড করা যায়নি।"));
    } finally {
      setLoading(false);
    }
  }, [organization, month, fetchFees]);

  useEffect(() => {
    load();
  }, [load]);

  const studentNames = useMemo(
    () => new Map(students.map((student) => [student.id, student.name])),
    [students]
  );
  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  );

  const totals = useMemo(() => {
    return records.reduce(
      (acc, record) => {
        const amount = Number(record.amount || 0);
        acc.total += amount;
        if (record.status === "paid") acc.paid += amount;
        else acc.due += amount;
        return acc;
      },
      { total: 0, paid: 0, due: 0 }
    );
  }, [records]);

  async function handleMarkPaid(record) {
    try {
      await payFee({ data: { id: record.id } });
      toast.success("ফি পরিশোধিত হিসেবে চিহ্নিত হয়েছে");
      load();
    } catch (err) {
      toast.error(friendlyError(err, "আপডেট করা যায়নি।"));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ফি ব্যবস্থাপনা"
        subtitle={`${bnMonth(month)} মাসের ফি সংগ্রহ ও বকেয়া তালিকা।`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              className={selectClass}
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              aria-label="মাস নির্বাচন"
            >
              {monthOptions(12).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Link
              to="/fees/entry"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3.5 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            >
              <Wallet className="h-4 w-4" />
              মাসিক ফি এন্ট্রি
            </Link>
            <Link
              to="/reports/dues"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
            >
              বকেয়া রিপোর্ট
            </Link>
            <Link
              to="/fees/categories"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <Tag className="h-4 w-4 text-primary" />
              ফি বিভাগ
            </Link>
            <button
              type="button"
              onClick={() => setOpen(true)}
              disabled={students.length === 0 || categories.length === 0}
              className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              ফি যোগ করুন
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="card-soft px-4 py-4">
          <p className="text-[11px] text-muted-foreground sm:text-xs">মোট নির্ধারিত</p>
          <p className="mt-1.5 font-display text-lg text-foreground sm:text-xl">
            {bnCurrency(totals.total)}
          </p>
        </div>
        <div className="card-soft px-4 py-4">
          <p className="text-[11px] text-muted-foreground sm:text-xs">আদায়</p>
          <p className="mt-1.5 font-display text-lg text-emerald-700 sm:text-xl">
            {bnCurrency(totals.paid)}
          </p>
        </div>
        <div className="card-soft px-4 py-4">
          <p className="text-[11px] text-muted-foreground sm:text-xs">বাকি</p>
          <p className="mt-1.5 font-display text-lg text-amber-700 sm:text-xl">
            {bnCurrency(totals.due)}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : records.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Wallet className="h-6 w-6" strokeWidth={1.7} />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">
            {bnMonth(month)} মাসের কোনো ফি রেকর্ড নেই
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {students.length === 0
              ? "আগে শিক্ষার্থী যোগ করুন, তারপর ফি রেকর্ড করুন।"
              : "শিক্ষার্থীর ফি যোগ করে হিসাব শুরু করুন।"}
          </p>
          {students.length === 0 ? (
            <Link
              to="/students/new"
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              নতুন শিক্ষার্থী যোগ করুন
            </Link>
          ) : (
            <Link
              to="/fees/entry"
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
            >
              <Wallet className="h-4 w-4" />
              মাসিক ফি এন্ট্রি করুন
            </Link>
          )}
        </div>
      ) : (
        <div className="card-soft divide-y divide-border/60">
          {records.map((record) => (
            <div
              key={record.id}
              className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {studentNames.get(record.student_id) || "শিক্ষার্থী"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {categoryNames.get(record.category_id) || "ফি"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-sm font-semibold text-foreground">
                  {bnCurrency(record.amount)}
                </span>
                {record.status === "paid" ? (
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-700">
                    পরিশোধিত
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleMarkPaid(record)}
                    className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-medium text-amber-700 hover:bg-amber-500/20"
                  >
                    বাকি · পরিশোধ করুন
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <FeeDialog
        open={open}
        onOpenChange={setOpen}
        students={students}
        categories={categories}
        defaultMonth={month}
        onSaved={load}
      />
    </div>
  );
}
