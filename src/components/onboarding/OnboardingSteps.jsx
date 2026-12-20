import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  Phone,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bn, bnCurrency } from "@/lib/bn";
import { SAMPLE_STUDENTS_CSV, parseStudentsCsv } from "@/lib/csv";

// Step 1: আপনার মাদ্রাসার তথ্য
export function StepOrgInfo({ form, onChange, onSubmit, saving, error }) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Building2 className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <div>
          <h2 className="font-display text-xl text-foreground">আপনার মাদ্রাসার তথ্য</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            প্রতিষ্ঠানের মূল তথ্য যাচাই করুন এবং ঠিকানা ও ফোন নম্বর যোগ করুন।
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="onb-org-name">প্রতিষ্ঠানের নাম *</Label>
          <Input
            id="onb-org-name"
            value={form.name}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="যেমন: দারুল উলুম হিফজ মাদরাসা"
            className="h-11"
            disabled={saving}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-org-address">ঠিকানা</Label>
          <Input
            id="onb-org-address"
            value={form.address}
            onChange={(e) => onChange("address", e.target.value)}
            placeholder="গ্রাম / এলাকা, থানা, জেলা"
            className="h-11"
            disabled={saving}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-org-phone">ফোন নম্বর</Label>
          <Input
            id="onb-org-phone"
            value={form.phone}
            onChange={(e) => onChange("phone", e.target.value)}
            placeholder="01XXXXXXXXX"
            inputMode="tel"
            className="h-11"
            disabled={saving}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex justify-end pt-2">
        <Button type="submit" className="h-11 gap-2 rounded-2xl px-6" disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              সংরক্ষণ হচ্ছে...
            </>
          ) : (
            <>
              পরবর্তী ধাপ
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

// Step 2: ফি বিভাগ তৈরি করুন
export function StepFeeCategories({ categories, onChange, onBack, onSubmit, saving, error }) {
  const updateItem = (key, field, value) => {
    onChange(
      categories.map((item) => (item._key === key ? { ...item, [field]: value } : item))
    );
  };

  const addCategory = () => {
    onChange([
      ...categories,
      {
        _key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: "",
        default_amount: "",
      },
    ]);
  };

  const removeCategory = (key) => {
    if (categories.length <= 1) {
      toast.error("কমপক্ষে একটি ফি বিভাগ রাখতে হবে।");
      return;
    }
    onChange(categories.filter((item) => item._key !== key));
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-foreground">ফি বিভাগ তৈরি করুন</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            ডিফল্ট বিভাগগুলোর নাম ও পরিমাণ পরিবর্তন করতে পারেন, অথবা নতুন বিভাগ যোগ/বাদ দিতে পারেন।
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addCategory}
          disabled={saving}
          className="shrink-0 gap-1.5 rounded-xl"
        >
          <Plus className="h-4 w-4" />
          যোগ করুন
        </Button>
      </div>

      <div className="space-y-3">
        {categories.map((item, idx) => (
          <div
            key={item._key}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-border/80 bg-muted/30 p-3.5 sm:grid-cols-[1fr_160px_auto] sm:items-end"
          >
            <div className="space-y-1">
              <Label htmlFor={`cat-name-${idx}`} className="text-xs text-muted-foreground">
                বিভাগের নাম
              </Label>
              <Input
                id={`cat-name-${idx}`}
                value={item.name}
                onChange={(e) => updateItem(item._key, "name", e.target.value)}
                placeholder="যেমন: আবাসিক"
                className="h-10 bg-card"
                disabled={saving}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`cat-amount-${idx}`} className="text-xs text-muted-foreground">
                ডিফল্ট পরিমাণ (৳)
              </Label>
              <Input
                id={`cat-amount-${idx}`}
                type="number"
                min="0"
                step="1"
                value={item.default_amount}
                onChange={(e) => updateItem(item._key, "default_amount", e.target.value)}
                placeholder="০"
                className="h-10 bg-card"
                disabled={saving}
              />
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => removeCategory(item._key)}
              disabled={saving}
              aria-label="বিভাগ মুছে ফেলুন"
              className="h-10 w-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        মোট {bn(categories.length)}টি বিভাগ · উদাহরণ: {bnCurrency(categories[0]?.default_amount || 0)}
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={saving} className="h-11 gap-2 rounded-2xl">
          <ArrowLeft className="h-4 w-4" />
          পূর্ববর্তী
        </Button>
        <Button type="submit" className="h-11 gap-2 rounded-2xl px-6" disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              সংরক্ষণ হচ্ছে...
            </>
          ) : (
            <>
              পরবর্তী ধাপ
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

// Step 3: শিক্ষার্থী যোগ করুন (ম্যানুয়াল + CSV)
export function StepStudents({
  savedStudents,
  csvPreview,
  onCsvPreviewChange,
  onAddManual,
  onImportCsv,
  onBack,
  onFinish,
  busy,
  error,
}) {
  const [mode, setMode] = useState("manual");
  const [manualForm, setManualForm] = useState({
    name: "",
    class_name: "",
    parent_phone: "",
    residential_status: false,
  });
  const [csvError, setCsvError] = useState("");
  const [csvSkipped, setCsvSkipped] = useState(0);
  const [fileName, setFileName] = useState("");
  const fileInputRef = useRef(null);

  const setField = (key, value) => setManualForm((cur) => ({ ...cur, [key]: value }));

  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualForm.name.trim() || !manualForm.class_name.trim()) return;
    const ok = await onAddManual({
      name: manualForm.name.trim(),
      class_name: manualForm.class_name.trim(),
      parent_phone: manualForm.parent_phone.trim(),
      residential_status: Boolean(manualForm.residential_status),
    });
    if (ok) {
      setManualForm({ name: "", class_name: "", parent_phone: "", residential_status: false });
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setCsvError("");
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseStudentsCsv(String(reader.result ?? ""));
      if (parsed.error) {
        setCsvError(parsed.error);
        setCsvSkipped(0);
        onCsvPreviewChange([]);
        return;
      }
      setCsvSkipped(parsed.skipped);
      onCsvPreviewChange(parsed.students);
      if (parsed.students.length === 0) {
        setCsvError("কোনো বৈধ শিক্ষার্থীর তথ্য পাওয়া যায়নি।");
      }
    };
    reader.onerror = () => {
      setCsvError("CSV ফাইলটি পড়া যায়নি। আবার চেষ্টা করুন।");
      onCsvPreviewChange([]);
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_STUDENTS_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "students-sample.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const removePreviewRow = (index) => {
    onCsvPreviewChange(csvPreview.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Users className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div>
            <h2 className="font-display text-xl text-foreground">শিক্ষার্থী যোগ করুন</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              একে একে ম্যানুয়ালি যোগ করুন অথবা CSV ফাইল আপলোড করুন। চাইলে পরেও যোগ করতে পারবেন।
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
          মোট সংরক্ষিত: {bn(savedStudents.length)} জন
        </span>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted/60 p-1.5">
        <button
          type="button"
          onClick={() => setMode("manual")}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
            mode === "manual"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <UserPlus className="h-4 w-4" />
          একে একে যোগ করুন
        </button>
        <button
          type="button"
          onClick={() => setMode("csv")}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
            mode === "csv"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Upload className="h-4 w-4" />
          CSV ফাইল আপলোড
        </button>
      </div>

      {mode === "manual" ? (
        <form onSubmit={handleManualSubmit} className="space-y-4 rounded-2xl border border-border/80 bg-muted/20 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="st-name">শিক্ষার্থীর নাম *</Label>
              <Input
                id="st-name"
                value={manualForm.name}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="যেমন: আব্দুল্লাহ আল মামুন"
                className="h-10 bg-card"
                disabled={busy}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-class">শ্রেণি / বিভাগ *</Label>
              <Input
                id="st-class"
                value={manualForm.class_name}
                onChange={(e) => setField("class_name", e.target.value)}
                placeholder="যেমন: হিফজ - ১ / কিতাব"
                className="h-10 bg-card"
                disabled={busy}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-phone">অভিভাবকের ফোন নম্বর</Label>
              <Input
                id="st-phone"
                value={manualForm.parent_phone}
                onChange={(e) => setField("parent_phone", e.target.value)}
                placeholder="01XXXXXXXXX"
                inputMode="tel"
                className="h-10 bg-card"
                disabled={busy}
              />
            </div>

            <div className="flex items-end">
              <label className="flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-input bg-card px-3 text-sm">
                <input
                  type="checkbox"
                  checked={manualForm.residential_status}
                  onChange={(e) => setField("residential_status", e.target.checked)}
                  disabled={busy}
                  className="h-4 w-4 accent-primary"
                />
                <span>আবাসিক শিক্ষার্থী</span>
              </label>
            </div>
          </div>

          <Button type="submit" variant="secondary" disabled={busy} className="h-10 gap-2 rounded-xl">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            তালিকায় যোগ করুন
          </Button>
        </form>
      ) : (
        <div className="space-y-4 rounded-2xl border border-border/80 bg-muted/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground">
              প্রয়োজনীয় কলাম:{" "}
              <code className="rounded bg-card px-1.5 py-0.5 text-foreground">
                name, class_name, parent_phone, residential_status
              </code>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={downloadSample} className="gap-1.5 rounded-xl">
              <Download className="h-3.5 w-3.5" />
              নমুনা CSV ডাউনলোড
            </Button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-card px-4 py-7 text-center transition-colors hover:border-primary/50"
          >
            <Upload className="h-6 w-6 text-primary" />
            <span className="mt-2 text-sm font-medium text-foreground">
              {fileName ? `ফাইল নির্বাচিত: ${fileName}` : "CSV ফাইল নির্বাচন করতে ক্লিক করুন"}
            </span>
            <span className="mt-1 text-xs text-muted-foreground">
              আবাসিক অবস্থার জন্য true/false অথবা আবাসিক/অনাবাসিক লিখতে পারেন
            </span>
          </button>

          {csvError && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {csvError}
            </p>
          )}

          {csvPreview.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">
                  প্রিভিউ: {bn(csvPreview.length)} জন শিক্ষার্থী
                  {csvSkipped > 0 && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      ({bn(csvSkipped)}টি অসম্পূর্ণ সারি বাদ দেওয়া হয়েছে)
                    </span>
                  )}
                </p>
                <Button type="button" size="sm" onClick={onImportCsv} disabled={busy} className="gap-1.5 rounded-xl">
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  প্রিভিউ সংরক্ষণ করুন
                </Button>
              </div>

              <div className="max-h-60 overflow-auto rounded-xl border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-secondary/80 text-secondary-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">নাম</th>
                      <th className="px-3 py-2 font-medium">শ্রেণি</th>
                      <th className="px-3 py-2 font-medium">ফোন</th>
                      <th className="px-3 py-2 font-medium">অবস্থা</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {csvPreview.map((row, idx) => (
                      <tr key={`${row.name}-${row.class_name}-${idx}`}>
                        <td className="px-3 py-2 font-medium text-foreground">{row.name}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.class_name}</td>
                        <td className="px-3 py-2 text-muted-foreground">{row.parent_phone || "—"}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              row.residential_status
                                ? "bg-primary/10 text-primary"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {row.residential_status ? "আবাসিক" : "অনাবাসিক"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removePreviewRow(idx)}
                            aria-label="সারি বাদ দিন"
                            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recently saved students */}
      {savedStudents.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            সাম্প্রতিক সংরক্ষিত শিক্ষার্থী ({bn(savedStudents.length)} জন)
          </p>
          <div className="max-h-44 divide-y divide-border/60 overflow-auto rounded-2xl border border-border/70 bg-card">
            {savedStudents.slice(0, 20).map((student) => (
              <div key={student.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                <div>
                  <p className="font-medium text-foreground">{student.name}</p>
                  <p className="text-muted-foreground">
                    {student.class_name}
                    {student.parent_phone && (
                      <span className="ml-2 inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {student.parent_phone}
                      </span>
                    )}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    student.residential_status
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {student.residential_status ? "আবাসিক" : "অনাবাসিক"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={busy} className="h-11 gap-2 rounded-2xl">
          <ArrowLeft className="h-4 w-4" />
          পূর্ববর্তী
        </Button>

        <Button type="button" onClick={onFinish} disabled={busy} className="h-11 gap-2 rounded-2xl px-6">
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              সম্পন্ন হচ্ছে...
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              সেটআপ সম্পন্ন করুন
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
