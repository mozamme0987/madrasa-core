import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, Loader2, Pencil, Plus } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import NoOrganization from "@/components/NoOrganization";
import HifzDialog from "@/components/hifz/HifzDialog";
import { toast } from "sonner";
import { useOrg } from "@/lib/OrgContext";
import { bn } from "@/lib/bn";
import { friendlyError } from "@/lib/errors";
import { listHifzData } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/hifz")({
  component: HifzPage,
});

function HifzPage() {
  const { organization } = useOrg();
  const fetchHifz = useServerFn(listHifzData);
  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    if (!organization) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const data = await fetchHifz();
      setRecords(data?.records ?? []);
      setStudents(data?.students ?? []);
    } catch (err) {
      const msg = friendlyError(err, "হিফজ তালিকা লোড করা যায়নি।");
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [organization, fetchHifz]);

  useEffect(() => {
    load();
  }, [load]);

  const studentNames = useMemo(
    () => new Map(students.map((student) => [student.id, student.name])),
    [students]
  );

  if (!organization) return <NoOrganization />;

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (record) => {
    setEditing(record);
    setOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="হিফজ অগ্রগতি"
        subtitle="শিক্ষার্থীদের মুখস্থ পাড়া ও পুনরাবৃত্তির অবস্থা যোগ ও সম্পাদনা করুন।"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/hifz/progress"
              className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
            >
              ৩০ পারা অগ্রগতি
            </Link>
            <Link
              to="/hifz/entry"
              className="inline-flex items-center gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            >
              <BookOpen className="h-4 w-4" />
              হিফজ এন্ট্রি
            </Link>
            <button
              type="button"
              onClick={openCreate}
              disabled={students.length === 0}
              className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              হিফজ যোগ করুন
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : loadError ? (
        <div role="alert" className="card-soft px-6 py-12 text-center">
          <p className="text-sm font-medium text-destructive">{loadError}</p>
          <button
            type="button"
            onClick={load}
            className="mt-4 inline-flex items-center rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      ) : records.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <BookOpen className="h-6 w-6" strokeWidth={1.7} />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">এখনো কোনো হিফজ রেকর্ড নেই</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {students.length === 0
              ? "আগে শিক্ষার্থী যোগ করুন, তারপর হিফজ অগ্রগতি লিখুন।"
              : "শিক্ষার্থীর মুখস্থ পাড়ার তথ্য যোগ করুন।"}
          </p>
          {students.length > 0 ? (
            <Link
              to="/hifz/entry"
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              হিফজ এন্ট্রি করুন
            </Link>
          ) : (
            <Link
              to="/students"
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
            >
              শিক্ষার্থী তালিকা দেখুন
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {records.map((record) => (
            <div key={record.id} className="card-soft p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {studentNames.get(record.student_id) || "শিক্ষার্থী"}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {record.surah_name || "সূরা উল্লেখ নেই"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={
                      record.status === "memorized"
                        ? "rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-700"
                        : "rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-medium text-amber-700"
                    }
                  >
                    {record.status === "memorized" ? "মুখস্থ" : "পুনরাবৃত্তি প্রয়োজন"}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEdit(record)}
                    aria-label="সম্পাদনা করুন"
                    className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>পাড়া {bn(record.para_number)}</span>
                <span>{bn(30)} পাড়ার মধ্যে</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className={
                    record.status === "memorized"
                      ? "h-full rounded-full bg-primary"
                      : "h-full rounded-full bg-amber-500"
                  }
                  style={{ width: `${Math.min(100, (record.para_number / 30) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <HifzDialog
        open={open}
        onOpenChange={setOpen}
        students={students}
        record={editing}
        onSaved={load}
      />
    </div>
  );
}
