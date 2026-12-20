import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  BookOpen,
  Loader2,
  Pencil,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import NoOrganization from "@/components/NoOrganization";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOrg } from "@/lib/OrgContext";
import { bn } from "@/lib/bn";
import { deleteHifzRecord, listHifzData, saveHifzRecord } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/hifz_/entry")({
  component: HifzEntryPage,
});

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function todayInputValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toDateInputValue(iso) {
  if (!iso) return todayInputValue();
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return todayInputValue();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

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
    return toDateInputValue(iso);
  }
}

function StatusBadge({ status }) {
  const memorized = status === "memorized";
  return (
    <span
      className={
        memorized
          ? "inline-flex shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
          : "inline-flex shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
      }
    >
      {memorized ? "মুখস্থ হয়েছে" : "রিভিশন প্রয়োজন"}
    </span>
  );
}

function HifzEntryPage() {
  const { organization } = useOrg();
  const fetchHifz = useServerFn(listHifzData);
  const saveHifz = useServerFn(saveHifzRecord);
  const removeHifz = useServerFn(deleteHifzRecord);
  const formRef = useRef(null);

  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  const [studentQuery, setStudentQuery] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    para_number: "",
    surah_name: "",
    status: "memorized",
    date: todayInputValue(),
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deletingTarget, setDeletingTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
      toast.error(err?.message || "হিফজ তথ্য লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [organization, fetchHifz]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.class_name || "").toLowerCase().includes(q)
    );
  }, [students, studentQuery]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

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

  if (!organization) return <NoOrganization />;

  function resetForm() {
    setEditingId(null);
    setForm({
      para_number: "",
      surah_name: "",
      status: "memorized",
      date: todayInputValue(),
    });
    setErrors({});
  }

  function handleSelectStudent(nextId) {
    setSelectedStudentId(nextId);
    resetForm();
  }

  function setField(key, value) {
    setForm((cur) => ({ ...cur, [key]: value }));
    if (errors[key]) {
      setErrors((cur) => ({ ...cur, [key]: "" }));
    }
  }

  function startEdit(record) {
    setEditingId(record.id);
    setForm({
      para_number: String(record.para_number ?? ""),
      surah_name: record.surah_name || "",
      status: record.status || "memorized",
      date: toDateInputValue(record.recorded_at || record.created_date),
    });
    setErrors({});
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validate() {
    const next = {};
    if (!selectedStudentId) {
      next.student = "প্রথমে একজন শিক্ষার্থী নির্বাচন করুন।";
    }
    const rawPara = String(form.para_number ?? "").trim();
    const para = Number(rawPara);
    if (!rawPara || !Number.isInteger(para) || para < 1 || para > 30) {
      next.para_number = "প্যারা নম্বর অবশ্যই ১ থেকে ৩০ এর মধ্যে একটি পূর্ণসংখ্যা হতে হবে।";
    }
    if (!form.date) {
      next.date = "তারিখ নির্বাচন করুন।";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      await saveHifz({
        data: {
          id: editingId || undefined,
          student_id: selectedStudentId,
          para_number: Number(form.para_number),
          surah_name: form.surah_name.trim(),
          status: form.status,
          recorded_at: form.date,
        },
      });
      toast.success(editingId ? "হিফজ রেকর্ড আপডেট হয়েছে" : "হিফজ এন্ট্রি সংরক্ষিত হয়েছে");
      resetForm();
      await load();
    } catch (err) {
      toast.error(err?.message || "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await removeHifz({ data: { id: deletingTarget.id } });
      toast.success("হিফজ রেকর্ড মুছে ফেলা হয়েছে");
      if (editingId === deletingTarget.id) resetForm();
      setDeletingTarget(null);
      await load();
    } catch (err) {
      toast.error(err?.message || "রেকর্ড মুছে ফেলা যায়নি।");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="হিফজ এন্ট্রি"
        subtitle="শিক্ষার্থী নির্বাচন করে নতুন হিফজ রেকর্ড যোগ ও সম্পাদনা করুন।"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/hifz/progress"
              search={selectedStudentId ? { studentId: selectedStudentId } : undefined}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3.5 text-sm font-medium text-primary hover:bg-primary/10"
            >
              ৩০ পারা অগ্রগতি
            </Link>
            <Link
              to="/hifz"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="h-4 w-4" />
              হিফজ তালিকা
            </Link>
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
            হিফজ এন্ট্রি দেওয়ার আগে অন্তত একজন শিক্ষার্থী যুক্ত থাকতে হবে।
          </p>
        </div>
      ) : (
        <>
          {/* Student Selector */}
          <div className="card-soft space-y-3 p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="hifz-student-search">শিক্ষার্থী খুঁজুন</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="hifz-student-search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="নাম বা ক্লাস লিখুন..."
                    className="h-11 pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hifz-student-select">শিক্ষার্থী নির্বাচন করুন *</Label>
                <select
                  id="hifz-student-select"
                  value={selectedStudentId}
                  onChange={(e) => handleSelectStudent(e.target.value)}
                  className={selectClass}
                >
                  <option value="">নির্বাচন করুন</option>
                  {filteredStudents.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} — {student.class_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {errors.student && (
              <p role="alert" className="text-xs text-destructive">
                {errors.student}
              </p>
            )}

            {selectedStudent && (
              <p className="text-xs text-muted-foreground">
                নির্বাচিত শিক্ষার্থী:{" "}
                <strong className="text-foreground">{selectedStudent.name}</strong> (
                {selectedStudent.class_name}) · মোট রেকর্ড: {bn(studentRecords.length)} টি
              </p>
            )}
          </div>

          {/* Add / Edit HifzRecord Form */}
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            className="card-soft space-y-4 p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg text-foreground">
                {editingId ? "হিফজ রেকর্ড সম্পাদনা করুন" : "নতুন হিফজ রেকর্ড যোগ করুন"}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                  বাতিল
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="entry-para">
                  প্যারা নম্বর <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="entry-para"
                  type="number"
                  min="1"
                  max="30"
                  step="1"
                  value={form.para_number}
                  onChange={(e) => setField("para_number", e.target.value)}
                  placeholder="১ - ৩০"
                  className="h-11"
                  disabled={saving}
                  aria-invalid={Boolean(errors.para_number)}
                  required
                />
                {errors.para_number && (
                  <p role="alert" className="text-xs text-destructive">
                    {errors.para_number}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="entry-surah">সূরা</Label>
                <Input
                  id="entry-surah"
                  type="text"
                  value={form.surah_name}
                  onChange={(e) => setField("surah_name", e.target.value)}
                  placeholder="যেমন: সূরা ইয়াসীন"
                  className="h-11"
                  disabled={saving}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="entry-status">স্ট্যাটাস</Label>
                <select
                  id="entry-status"
                  value={form.status}
                  onChange={(e) => setField("status", e.target.value)}
                  className={selectClass}
                  disabled={saving}
                >
                  <option value="memorized">মুখস্থ হয়েছে</option>
                  <option value="needs_revision">রিভিশন প্রয়োজন</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="entry-date">তারিখ</Label>
                <Input
                  id="entry-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => setField("date", e.target.value)}
                  className="h-11"
                  disabled={saving}
                  aria-invalid={Boolean(errors.date)}
                  required
                />
                {errors.date && (
                  <p role="alert" className="text-xs text-destructive">
                    {errors.date}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button type="submit" disabled={saving} className="h-11 gap-2 rounded-2xl px-6">
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    সংরক্ষণ হচ্ছে...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    এন্ট্রি সংরক্ষণ করুন
                  </>
                )}
              </Button>
            </div>
          </form>

          {/* Recent HifzRecords Table / Cards */}
          <div className="space-y-3">
            <h3 className="font-display text-lg text-foreground">
              সাম্প্রতিক হিফজ রেকর্ড
              {selectedStudent ? ` — ${selectedStudent.name}` : ""}
            </h3>

            {!selectedStudentId ? (
              <div className="card-soft px-6 py-10 text-center text-sm text-muted-foreground">
                রেকর্ড দেখতে একজন শিক্ষার্থী নির্বাচন করুন।
              </div>
            ) : studentRecords.length === 0 ? (
              <div className="card-soft px-6 py-10 text-center text-sm text-muted-foreground">
                এই শিক্ষার্থীর এখনো কোনো হিফজ রেকর্ড নেই।
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="card-soft hidden overflow-hidden md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border/70 bg-secondary/60 text-xs text-secondary-foreground">
                      <tr>
                        <th className="px-5 py-3.5 font-medium">তারিখ</th>
                        <th className="px-4 py-3.5 font-medium">প্যারা</th>
                        <th className="px-4 py-3.5 font-medium">সূরা</th>
                        <th className="px-4 py-3.5 font-medium">স্ট্যাটাস</th>
                        <th className="px-5 py-3.5 text-right font-medium">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {studentRecords.map((rec) => (
                        <tr key={rec.id} className="transition-colors hover:bg-muted/25">
                          <td className="px-5 py-3.5 text-muted-foreground">
                            {formatDateBn(rec.recorded_at || rec.created_date)}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-foreground">
                            প্যারা {bn(rec.para_number)}
                          </td>
                          <td className="px-4 py-3.5 text-muted-foreground">
                            {rec.surah_name || "—"}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge status={rec.status} />
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(rec)}
                                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                সম্পাদনা
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTarget(rec)}
                                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                মুছুন
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="space-y-3 md:hidden">
                  {studentRecords.map((rec) => (
                    <div key={rec.id} className="card-soft space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            প্যারা {bn(rec.para_number)}
                            {rec.surah_name ? ` · ${rec.surah_name}` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateBn(rec.recorded_at || rec.created_date)}
                          </p>
                        </div>
                        <StatusBadge status={rec.status} />
                      </div>
                      <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-2.5">
                        <button
                          type="button"
                          onClick={() => startEdit(rec)}
                          className="inline-flex items-center gap-1 rounded-xl border border-border px-2.5 py-1.5 text-xs font-medium text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          সম্পাদনা
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTarget(rec)}
                          className="inline-flex items-center gap-1 rounded-xl border border-destructive/30 px-2.5 py-1.5 text-xs font-medium text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          মুছুন
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingTarget(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">হিফজ রেকর্ড মুছে ফেলবেন?</DialogTitle>
            <DialogDescription className="text-sm">
              প্যারা {bn(deletingTarget?.para_number)} এর এই রেকর্ডটি স্থায়ীভাবে মুছে যাবে।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeletingTarget(null)}
              className="rounded-xl"
            >
              বাতিল
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={confirmDelete}
              className="rounded-xl"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              মুছে ফেলুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
