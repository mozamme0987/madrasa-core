import { useCallback, useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Loader2, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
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
import { bn, bnCurrency } from "@/lib/bn";
import {
  deleteFeeCategory,
  listFeeCategoriesWithCounts,
  upsertFeeCategory,
} from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/fees_/categories")({
  component: FeeCategoriesRoute,
});

const DELETE_CONFIRM_MESSAGE =
  "আপনি কি নিশ্চিত? এই বিভাগের অধীনে থাকা ফি রেকর্ডগুলোও মুছে যাবে।";

function FeeCategoriesRoute() {
  return (
    <RequireAdmin>
      <FeeCategoriesPage />
    </RequireAdmin>
  );
}

function FeeCategoriesPage() {
  const fetchCategories = useServerFn(listFeeCategoriesWithCounts);
  const saveCategory = useServerFn(upsertFeeCategory);
  const removeCategory = useServerFn(deleteFeeCategory);

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", default_amount: "" });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [deletingTarget, setDeletingTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchCategories();
      setCategories(res?.categories ?? []);
    } catch (err) {
      toast.error(err?.message || "ফি বিভাগ লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [fetchCategories]);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ name: "", default_amount: "" });
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(category) {
    setEditing(category);
    setForm({
      name: category.name || "",
      default_amount: String(category.default_amount ?? 0),
    });
    setFormError("");
    setModalOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    const name = form.name.trim();
    const amount = form.default_amount === "" ? 0 : Number(form.default_amount);

    if (!name) {
      setFormError("বিভাগের নাম লিখুন।");
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      setFormError("সঠিক ডিফল্ট পরিমাণ লিখুন (০ বা তার বেশি)।");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      await saveCategory({
        data: {
          id: editing?.id,
          name,
          default_amount: amount,
        },
      });
      toast.success(editing ? "ফি বিভাগ আপডেট হয়েছে" : "নতুন ফি বিভাগ যোগ হয়েছে");
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err?.message || "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await removeCategory({ data: { id: deletingTarget.id } });
      toast.success("ফি বিভাগ মুছে ফেলা হয়েছে");
      setDeletingTarget(null);
      load();
    } catch (err) {
      toast.error(err?.message || "ফি বিভাগ মুছে ফেলা যায়নি।");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ফি বিভাগ ব্যবস্থাপনা"
        subtitle="মাদরাসার ফি বিভাগসমূহ ও ডিফল্ট পরিমাণ নির্ধারণ করুন।"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/fees"
              className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="h-4 w-4" />
              ফি পাতা
            </Link>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              নতুন বিভাগ যোগ করুন
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : categories.length === 0 ? (
        <div className="card-soft px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Tag className="h-6 w-6" strokeWidth={1.7} />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">এখনো কোনো ফি বিভাগ নেই</p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
          >
            <Plus className="h-4 w-4" />
            নতুন বিভাগ যোগ করুন
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Desktop Table */}
          <div className="card-soft hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border/70 bg-secondary/50 text-xs text-secondary-foreground">
                <tr>
                  <th className="px-5 py-3.5 font-medium">বিভাগের নাম</th>
                  <th className="px-5 py-3.5 font-medium">ডিফল্ট পরিমাণ</th>
                  <th className="px-5 py-3.5 font-medium">ফি রেকর্ড</th>
                  <th className="px-5 py-3.5 text-right font-medium">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {categories.map((cat) => {
                  const locked = Boolean(cat.isDefault && cat.recordCount > 0);
                  return (
                    <tr key={cat.id} className="transition-colors hover:bg-muted/30">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">{cat.name}</span>
                          {cat.isDefault && (
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                              ডিফল্ট
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-foreground">
                        {bnCurrency(cat.default_amount || 0)}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground">
                        {bn(cat.recordCount || 0)} টি
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(cat)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            সম্পাদনা
                          </button>
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => setDeletingTarget(cat)}
                            title={
                              locked
                                ? "এই ডিফল্ট বিভাগে ফি রেকর্ড থাকায় মুছে ফেলা যাবে না"
                                : "বিভাগ মুছে ফেলুন"
                            }
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            মুছুন
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {categories.map((cat) => {
              const locked = Boolean(cat.isDefault && cat.recordCount > 0);
              return (
                <div key={cat.id} className="card-soft space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-foreground">{cat.name}</p>
                        {cat.isDefault && (
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                            ডিফল্ট
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        ফি রেকর্ড: {bn(cat.recordCount || 0)} টি
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-primary">
                      {bnCurrency(cat.default_amount || 0)}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      সম্পাদনা
                    </button>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => setDeletingTarget(cat)}
                      className="inline-flex items-center gap-1 rounded-xl border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      মুছুন
                    </button>
                  </div>

                  {locked && (
                    <p className="text-[11px] text-muted-foreground">
                      এই ডিফল্ট বিভাগে ফি রেকর্ড থাকায় এটি মুছে ফেলা যাবে না।
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open && !saving) setModalOpen(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              {editing ? "ফি বিভাগ সম্পাদনা" : "নতুন বিভাগ যোগ করুন"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="fee-cat-name">বিভাগের নাম</Label>
              <Input
                id="fee-cat-name"
                value={form.name}
                onChange={(e) => {
                  setForm((c) => ({ ...c, name: e.target.value }));
                  if (formError) setFormError("");
                }}
                placeholder="যেমন: আবাসিক / পরীক্ষা ফি"
                className="h-11"
                disabled={saving}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fee-cat-amount">ডিফল্ট পরিমাণ (৳)</Label>
              <Input
                id="fee-cat-amount"
                type="number"
                min="0"
                step="1"
                value={form.default_amount}
                onChange={(e) => {
                  setForm((c) => ({ ...c, default_amount: e.target.value }));
                  if (formError) setFormError("");
                }}
                placeholder="০"
                className="h-11"
                disabled={saving}
              />
            </div>

            {formError && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {formError}
              </p>
            )}

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="rounded-xl"
              >
                বাতিল
              </Button>
              <Button type="submit" disabled={saving} className="rounded-xl">
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "আপডেট করুন" : "সংরক্ষণ করুন"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deletingTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingTarget(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">বিভাগ মুছে ফেলবেন?</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {DELETE_CONFIRM_MESSAGE}
              {deletingTarget && (
                <span className="mt-2 block text-xs text-muted-foreground">
                  বিভাগ: <strong className="text-foreground">{deletingTarget.name}</strong> (
                  {bn(deletingTarget.recordCount || 0)}টি ফি রেকর্ড)
                </span>
              )}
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
