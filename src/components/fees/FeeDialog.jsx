import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { currentMonth, monthOptions } from "@/lib/bn";
import { createFeeRecord } from "@/lib/server-fns";

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export default function FeeDialog({
  open,
  onOpenChange,
  students,
  categories,
  defaultMonth,
  onSaved,
}) {
  const createFee = useServerFn(createFeeRecord);
  const [form, setForm] = useState({
    student_id: "",
    category_id: "",
    amount: "",
    status: "due",
    month: defaultMonth || currentMonth(),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm({
        student_id: "",
        category_id: "",
        amount: "",
        status: "due",
        month: defaultMonth || currentMonth(),
      });
      setError("");
    }
  }, [open, defaultMonth]);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  function selectCategory(categoryId) {
    const category = categories.find((item) => item.id === categoryId);
    setForm((current) => ({
      ...current,
      category_id: categoryId,
      amount: category?.default_amount ? String(category.default_amount) : current.amount,
    }));
  }

  async function save(event) {
    event.preventDefault();
    if (!form.student_id || !form.category_id) {
      setError("শিক্ষার্থী ও ফি ক্যাটাগরি নির্বাচন করুন।");
      return;
    }
    if (form.amount === "" || Number(form.amount) < 0) {
      setError("সঠিক টাকার পরিমাণ লিখুন।");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await createFee({
        data: {
          student_id: form.student_id,
          category_id: form.category_id,
          amount: Number(form.amount),
          status: form.status,
          month: form.month,
        },
      });
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setError(err?.message || "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">ফি যোগ করুন</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="fee-student">শিক্ষার্থী</Label>
            <select
              id="fee-student"
              className={selectClass}
              value={form.student_id}
              onChange={(event) => set("student_id", event.target.value)}
              required
            >
              <option value="">নির্বাচন করুন</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name} — {student.class_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fee-category">ফি ক্যাটাগরি</Label>
            <select
              id="fee-category"
              className={selectClass}
              value={form.category_id}
              onChange={(event) => selectCategory(event.target.value)}
              required
            >
              <option value="">নির্বাচন করুন</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fee-amount">টাকার পরিমাণ</Label>
              <Input
                id="fee-amount"
                type="number"
                min="0"
                step="1"
                value={form.amount}
                onChange={(event) => set("amount", event.target.value)}
                placeholder="১৫০০"
                className="h-11"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fee-status">অবস্থা</Label>
              <select
                id="fee-status"
                className={selectClass}
                value={form.status}
                onChange={(event) => set("status", event.target.value)}
              >
                <option value="due">বাকি</option>
                <option value="paid">পরিশোধিত</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fee-month">মাস</Label>
            <select
              id="fee-month"
              className={selectClass}
              value={form.month}
              onChange={(event) => set("month", event.target.value)}
            >
              {monthOptions(12).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="h-11 w-full" disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            সংরক্ষণ করুন
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
