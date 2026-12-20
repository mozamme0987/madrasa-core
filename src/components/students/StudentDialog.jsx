import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { addOnboardingStudents, updateStudent } from "@/lib/server-fns";

const QUICK_CLASSES = ["হিফজ বিভাগ", "কিতাব বিভাগ"];

export default function StudentDialog({ open, onOpenChange, student, onSaved }) {
  const addStudents = useServerFn(addOnboardingStudents);
  const editStudent = useServerFn(updateStudent);
  const [form, setForm] = useState({
    name: "",
    class_name: "",
    parent_phone: "",
    residential_status: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (student) {
      setForm({
        name: student.name || "",
        class_name: student.class_name || "",
        parent_phone: student.parent_phone || "",
        residential_status: Boolean(student.residential_status),
      });
    } else {
      setForm({ name: "", class_name: "", parent_phone: "", residential_status: false });
    }
    setError("");
  }, [open, student]);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function save(event) {
    event.preventDefault();
    if (!form.name.trim() || !form.class_name.trim()) {
      setError("শিক্ষার্থীর নাম ও ক্লাস লিখুন।");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (student?.id) {
        await editStudent({
          data: {
            id: student.id,
            name: form.name.trim(),
            class_name: form.class_name.trim(),
            parent_phone: form.parent_phone.trim(),
            residential_status: Boolean(form.residential_status),
          },
        });
        toast.success("শিক্ষার্থীর তথ্য আপডেট হয়েছে");
      } else {
        await addStudents({
          data: {
            students: [
              {
                name: form.name.trim(),
                class_name: form.class_name.trim(),
                parent_phone: form.parent_phone.trim(),
                residential_status: Boolean(form.residential_status),
              },
            ],
          },
        });
        toast.success("নতুন শিক্ষার্থী যোগ করা হয়েছে");
      }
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
            {student ? "শিক্ষার্থীর তথ্য সম্পাদনা" : "নতুন শিক্ষার্থী যোগ করুন"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="student-name">শিক্ষার্থীর নাম</Label>
            <Input
              id="student-name"
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
              placeholder="যেমন: আবদুল্লাহ আল মামুন"
              className="h-11"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-class">ক্লাস / বিভাগ</Label>
            <Input
              id="student-class"
              value={form.class_name}
              onChange={(event) => set("class_name", event.target.value)}
              placeholder="যেমন: হিফজ বিভাগ"
              className="h-11"
              required
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_CLASSES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => set("class_name", item)}
                  className="rounded-full border border-border bg-secondary px-3 py-1 text-[11px] font-medium text-secondary-foreground"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-phone">অভিভাবকের ফোন</Label>
            <Input
              id="student-phone"
              value={form.parent_phone}
              onChange={(event) => set("parent_phone", event.target.value)}
              placeholder="01XXXXXXXXX"
              className="h-11"
              inputMode="tel"
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-secondary/50 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">আবাসিক শিক্ষার্থী</p>
              <p className="text-[11px] text-muted-foreground">মাদরাসার আবাসিক হলে চালু করুন</p>
            </div>
            <Switch
              checked={form.residential_status}
              onCheckedChange={(checked) => set("residential_status", checked)}
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="h-11 w-full" disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {student ? "আপডেট করুন" : "সংরক্ষণ করুন"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
