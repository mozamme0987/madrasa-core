import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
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
import { useOrg } from "@/lib/OrgContext";
import { bn } from "@/lib/bn";
import { deleteStudent, listStudents } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/students")({
  component: StudentsPage,
});

const PAGE_SIZE = 20;

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function StatusBadge({ residential }) {
  return (
    <span
      className={
        residential
          ? "inline-flex shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary"
          : "inline-flex shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
      }
    >
      {residential ? "আবাসিক" : "অনাবাসিক"}
    </span>
  );
}

function StudentsPage() {
  const { organization, role } = useOrg();
  const isAdmin = role === "admin";
  const fetchStudents = useServerFn(listStudents);
  const removeStudent = useServerFn(deleteStudent);

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);


  const [deletingStudent, setDeletingStudent] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!organization) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await fetchStudents();
      setStudents(result?.students ?? []);
    } catch (err) {
      toast.error(err?.message || "শিক্ষার্থীর তালিকা লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [organization, fetchStudents]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return students.filter((student) => {
      if (statusFilter === "residential" && !student.residential_status) return false;
      if (statusFilter === "non_residential" && student.residential_status) return false;
      if (!query) return true;
      const nameMatch = String(student.name || "").toLowerCase().includes(query);
      const classMatch = String(student.class_name || "").toLowerCase().includes(query);
      return nameMatch || classMatch;
    });
  }, [students, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  if (!organization) return <NoOrganization />;



  async function confirmDelete() {
    if (!deletingStudent) return;
    setDeleting(true);
    try {
      await removeStudent({ data: { id: deletingStudent.id } });
      toast.success("শিক্ষার্থী মুছে ফেলা হয়েছে");
      setDeletingStudent(null);
      load();
    } catch (err) {
      toast.error(err?.message || "শিক্ষার্থী মুছে ফেলা যায়নি।");
    } finally {
      setDeleting(false);
    }
  }

  const startIndex = filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(page * PAGE_SIZE, filtered.length);

  return (
    <div className="space-y-6">
      <PageHeader
        title="শিক্ষার্থী"
        subtitle={
          isAdmin
            ? "মাদরাসার সব শিক্ষার্থীর তালিকা ও তথ্য পরিচালনা করুন।"
            : "মাদরাসার সব শিক্ষার্থীর তালিকা (শুধুমাত্র দেখার অনুমতি)।"
        }
        action={
          isAdmin ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/students/import"
                className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <Upload className="h-4 w-4" />
                CSV আপলোড
              </Link>
              <Link
                to="/students/new"
                className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-95"
              >
                <Plus className="h-4 w-4" />
                নতুন শিক্ষার্থী যোগ করুন
              </Link>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground">
              <Eye className="h-3.5 w-3.5" />
              শুধুমাত্র দেখার অনুমতি
            </span>
          )
        }
      />

      {/* Search & Filter */}
      {students.length > 0 && (
        <div className="card-soft flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="নাম বা ক্লাস দিয়ে খুঁজুন..."
              aria-label="নাম বা ক্লাস দিয়ে খুঁজুন"
              className="h-10 pl-9"
            />
          </div>
          <div className="flex items-center gap-2 sm:shrink-0">
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="আবাসিক অবস্থা অনুযায়ী ফিল্টার"
              className={`${selectClass} w-full sm:w-44`}
            >
              <option value="all">সকল</option>
              <option value="residential">আবাসিক</option>
              <option value="non_residential">অনাবাসিক</option>
            </select>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : students.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Users className="h-6 w-6" strokeWidth={1.7} />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">
            কোনো শিক্ষার্থী নেই। প্রথম শিক্ষার্থী যোগ করুন।
          </p>
          {isAdmin && (
            <Link
              to="/students/new"
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              নতুন শিক্ষার্থী যোগ করুন
            </Link>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card-soft px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">কোনো ফলাফল পাওয়া যায়নি</p>
          <p className="mt-1 text-xs text-muted-foreground">
            অন্য নাম, ক্লাস বা ফিল্টার দিয়ে চেষ্টা করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
            }}
            className="mt-4 inline-flex items-center rounded-xl border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
          >
            ফিল্টার মুছে ফেলুন
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="card-soft hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border/70 bg-secondary/50 text-xs text-secondary-foreground">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">নাম</th>
                    <th className="px-5 py-3.5 font-medium">ক্লাস</th>
                    <th className="px-5 py-3.5 font-medium">অভিভাবকের ফোন</th>
                    <th className="px-5 py-3.5 font-medium">আবাসিক অবস্থা</th>
                    {isAdmin && (
                      <th className="px-5 py-3.5 text-right font-medium">অ্যাকশন</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginated.map((student) => (
                    <tr
                      key={student.id}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-foreground">{student.name}</p>
                        {student.name_ar && (
                          <p dir="rtl" lang="ar" className="text-left text-xs text-muted-foreground">
                            {student.name_ar}
                            {student.name_ar_status === "verified" && (
                              <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 align-middle" title="যাচাই করা হয়েছে" />
                            )}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground">
                        {student.class_name}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground">
                        {student.parent_phone ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5" />
                            {student.parent_phone}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge residential={student.residential_status} />
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to="/students/$studentId/edit"
                              params={{ studentId: student.id }}
                              aria-label="সম্পাদনা করুন"
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              সম্পাদনা
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeletingStudent(student)}
                              aria-label="মুছে ফেলুন"
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              মুছুন
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {paginated.map((student) => (
              <div key={student.id} className="card-soft p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <Users className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {student.name}
                      </p>
                      {student.name_ar && (
                        <p dir="rtl" lang="ar" className="truncate text-left text-xs text-muted-foreground">
                          {student.name_ar}
                        </p>
                      )}
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {student.class_name}
                      </p>
                    </div>
                  </div>
                  <StatusBadge residential={student.residential_status} />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    <span>{student.parent_phone || "ফোন নম্বর নেই"}</span>
                  </p>

                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <Link
                        to="/students/$studentId/edit"
                        params={{ studentId: student.id }}
                        className="inline-flex items-center gap-1 rounded-xl border border-border px-2.5 py-1.5 text-xs font-medium text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        সম্পাদনা
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeletingStudent(student)}
                        className="inline-flex items-center gap-1 rounded-xl border border-destructive/30 px-2.5 py-1.5 text-xs font-medium text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        মুছুন
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-muted-foreground">
            <p>
              দেখানো হচ্ছে {bn(startIndex)}–{bn(endIndex)} / মোট {bn(filtered.length)} জন শিক্ষার্থী
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((cur) => Math.max(1, cur - 1))}
                  className="h-9 gap-1 rounded-xl"
                >
                  <ChevronLeft className="h-4 w-4" />
                  পূর্ববর্তী
                </Button>
                <span className="px-2 text-xs font-medium text-foreground">
                  পৃষ্ঠা {bn(page)} / {bn(totalPages)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((cur) => Math.min(totalPages, cur + 1))}
                  className="h-9 gap-1 rounded-xl"
                >
                  পরবর্তী
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {isAdmin && (
        <>


          <Dialog
            open={Boolean(deletingStudent)}
            onOpenChange={(open) => {
              if (!open && !deleting) setDeletingStudent(null);
            }}
          >
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle className="font-display text-lg">শিক্ষার্থী মুছে ফেলবেন?</DialogTitle>
                <DialogDescription className="text-sm">
                  <span className="font-medium text-foreground">{deletingStudent?.name}</span> এর তথ্য তালিকা থেকে স্থায়ীভাবে মুছে যাবে।
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => setDeletingStudent(null)}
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
        </>
      )}
    </div>
  );
}
