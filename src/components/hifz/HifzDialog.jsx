import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveHifzRecord } from "@/lib/server-fns";

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export default function HifzDialog({ open, onOpenChange, students, record, onSaved }) {
  const saveHifz = useServerFn(saveHifzRecord);
  const [form, setForm] = useState({
    student_id: "",
    para_number: "",
    surah_name: "",
    status: "memorized",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (record) {
      setForm({
        student_id: record.student_id || "",
        para_number: String(record.para_number ?? ""),
        surah_name: record.surah_name || "",
        status: record.status || "memorized",
      });
    } else {
      setForm({ student_id: "", para_number: "", surah_name: "", status: "memorized" });
    }
    setError("");
  }, [open, record]);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function save(event) {
    event.preventDefault();
    const para = Number(form.para_number);
    if (!form.student_id) {
      setError("শিক্ষার্থী নির্বাচন করুন।");
      return;
    }
    if (!para || para < 1 || para > 30) {
      setError("পাড়া নম্বর ১ থেকে ৩০ এর মধ্যে হতে হবে।");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await saveHifz({
        data: {
          id: record?.id,
          student_id: form.student_id,
          para_number: para,
          surah_name: form.surah_name.trim(),
          status: form.status,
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
          <DialogTitle className="font-display text-xl">
            {record ? "হিফজ রেকর্ড সম্পাদনা করুন" : "হিফজ রেকর্ড যোগ করুন"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="hifz-student">শিক্ষার্থী</Label>
            <select
              id="hifz-student"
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="hifz-para">পাড়া নম্বর</Label>
              <Input
                id="hifz-para"
                type="number"
                min="1"
                max="30"
                value={form.para_number}
                onChange={(event) => set("para_number", event.target.value)}
                placeholder="১ - ৩০"
                className="h-11"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hifz-status">অবস্থা</Label>
              <select
                id="hifz-status"
                className={selectClass}
                value={form.status}
                onChange={(event) => set("status", event.target.value)}
              >
                <option value="memorized">মুখস্থ</option>
                <option value="needs_revision">পুনরাবৃত্তি প্রয়োজন</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hifz-surah">সূরার নাম</Label>
            <Input
              id="hifz-surah"
              value={form.surah_name}
              onChange={(event) => set("surah_name", event.target.value)}
              placeholder="যেমন: সূরা ইউসুফ"
              className="h-11"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="h-11 w-full" disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {record ? "আপডেট করুন" : "সংরক্ষণ করুন"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
