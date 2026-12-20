import { useMemo, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import { Button } from "@/components/ui/button";
import { bn } from "@/lib/bn";
import { SAMPLE_STUDENTS_CSV, parseStudentsCsv } from "@/lib/csv";
import { importStudentsBulk } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/students_/import")({
  component: ImportStudentsRoute,
});

function ImportStudentsRoute() {
  return (
    <RequireAdmin>
      <ImportStudentsPage />
    </RequireAdmin>
  );
}

function ImportStudentsPage() {
  const bulkImport = useServerFn(importStudentsBulk);
  const fileInputRef = useRef(null);

  const [fileName, setFileName] = useState("");
  const [validRows, setValidRows] = useState([]);
  const [invalidRows, setInvalidRows] = useState([]);
  const [parseError, setParseError] = useState("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);

  const sampleHref = useMemo(
    () => `data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_STUDENTS_CSV)}`,
    []
  );

  function resetSelection() {
    setFileName("");
    setValidRows([]);
    setInvalidRows([]);
    setParseError("");
    setResult(null);
  }

  function processFile(file) {
    if (!file) return;
    setResult(null);
    setParseError("");
    setValidRows([]);
    setInvalidRows([]);
    setFileName(file.name);

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setParseError("অবৈধ ফাইল ফরম্যাট। শুধুমাত্র .csv ফাইল আপলোড করুন।");
      return;
    }

    if (file.size === 0) {
      setParseError("ফাইলটি খালি। অনুগ্রহ করে শিক্ষার্থীর তথ্যসহ CSV ফাইল নির্বাচন করুন।");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseStudentsCsv(String(reader.result ?? ""));
      if (parsed.error) {
        setParseError(parsed.error);
        return;
      }
      setValidRows(parsed.students);
      setInvalidRows(parsed.invalidRows ?? []);
      if (parsed.students.length === 0 && (parsed.invalidRows ?? []).length > 0) {
        setParseError("কোনো বৈধ শিক্ষার্থীর সারি পাওয়া যায়নি। নিচের ত্রুটিগুলো যাচাই করুন।");
      }
    };
    reader.onerror = () => {
      setParseError("CSV ফাইলটি পড়া যায়নি। আবার চেষ্টা করুন।");
    };
    reader.readAsText(file, "utf-8");
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    processFile(file);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    processFile(file);
  }

  function removeValidRow(index) {
    setValidRows((current) => current.filter((_, idx) => idx !== index));
  }

  async function handleConfirmImport() {
    if (validRows.length === 0) return;
    setImporting(true);
    setParseError("");
    try {
      const res = await bulkImport({
        data: {
          students: validRows.map((row) => ({
            name: row.name,
            class_name: row.class_name,
            parent_phone: row.parent_phone,
            residential_status: row.residential_status,
          })),
        },
      });
      const succeeded = Number(res?.succeeded ?? 0);
      const totalFailed = Number(res?.failed ?? 0) + invalidRows.length;
      const message = `${bn(succeeded)} জন শিক্ষার্থী সফলভাবে যোগ হয়েছে, ${bn(totalFailed)}টি ব্যর্থ`;
      setResult({ succeeded, failed: totalFailed, message });
      setValidRows([]);
      setInvalidRows([]);
      toast.success(message);
    } catch (err) {
      setParseError(err?.message || "শিক্ষার্থী ইমপোর্ট করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="CSV থেকে শিক্ষার্থী ইমপোর্ট"
        subtitle="একসাথে অনেক শিক্ষার্থী যোগ করতে CSV ফাইল আপলোড করুন।"
        action={
          <Link
            to="/students"
            className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary"
          >
            <ArrowLeft className="h-4 w-4" />
            তালিকায় ফিরুন
          </Link>
        }
      />

      {/* Upload & Sample Download Card */}
      <div className="card-soft space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">প্রয়োজনীয় কলাম ফরম্যাট</p>
            <p className="text-xs text-muted-foreground">
              <code className="rounded bg-secondary px-1.5 py-0.5 text-foreground">
                name, class_name, parent_phone, residential_status
              </code>
            </p>
          </div>
          <a
            href={sampleHref}
            download="students-sample.csv"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-secondary/50 px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Download className="h-4 w-4 text-primary" />
            নমুনা CSV ডাউনলোড করুন
          </a>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="hidden"
        />

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-muted/20 px-4 py-10 text-center transition-colors hover:border-primary/50"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <FileSpreadsheet className="h-6 w-6" />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">
            {fileName ? `নির্বাচিত ফাইল: ${fileName}` : "CSV ফাইল এখানে ছেড়ে দিন অথবা নির্বাচন করুন"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            আবাসিক অবস্থার জন্য true/false অথবা আবাসিক/অনাবাসিক ব্যবহার করা যাবে
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="gap-2 rounded-xl"
            >
              <Upload className="h-4 w-4" />
              CSV ফাইল নির্বাচন করুন
            </Button>
            {fileName && (
              <Button
                type="button"
                variant="ghost"
                disabled={importing}
                onClick={resetSelection}
                className="rounded-xl text-muted-foreground"
              >
                রিসেট করুন
              </Button>
            )}
          </div>
        </div>

        {parseError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-destructive/10 px-4 py-3 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}
      </div>

      {/* Result Banner */}
      {result && (
        <div
          role="status"
          className="card-soft flex flex-col items-center justify-between gap-4 border-primary/30 bg-primary/5 p-6 text-center sm:flex-row sm:text-left"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div>
              <p className="text-base font-semibold text-foreground">{result.message}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                নতুন শিক্ষার্থীরা এখন আপনার মাদ্রাসার তালিকায় যুক্ত হয়েছে।
              </p>
            </div>
          </div>
          <Link
            to="/students"
            className="inline-flex shrink-0 items-center justify-center rounded-2xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            শিক্ষার্থী তালিকা দেখুন
          </Link>
        </div>
      )}

      {/* Preview Table */}
      {(validRows.length > 0 || invalidRows.length > 0) && (
        <div className="card-soft space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg text-foreground">প্রিভিউ</h2>
              <p className="text-xs text-muted-foreground">
                বৈধ: {bn(validRows.length)} জন
                {invalidRows.length > 0 && ` · ত্রুটিপূর্ণ: ${bn(invalidRows.length)}টি (বাদ পড়বে)`}
              </p>
            </div>

            {validRows.length > 0 && (
              <Button
                type="button"
                disabled={importing}
                onClick={handleConfirmImport}
                className="h-10 gap-2 rounded-2xl px-5"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    ইমপোর্ট হচ্ছে...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    {bn(validRows.length)} জন শিক্ষার্থী নিশ্চিত করুন
                  </>
                )}
              </Button>
            )}
          </div>

          {/* Mobile Cards (< 768px) */}
          <div className="space-y-2.5 md:hidden">
            {validRows.map((row, idx) => (
              <div key={`m-valid-${row.rowNumber}-${idx}`} className="rounded-2xl border border-border bg-muted/20 p-3.5 text-xs space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">{row.name}</p>
                    <p className="text-muted-foreground">সারি {bn(row.rowNumber)} · {row.class_name}</p>
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                    বৈধ
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-muted-foreground">
                    {row.parent_phone || "ফোন নেই"} · {row.residential_status ? "আবাসিক" : "অনাবাসিক"}
                  </span>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => removeValidRow(idx)}
                    aria-label="সারি বাদ দিন"
                    className="rounded-lg p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {invalidRows.map((row, idx) => (
              <div key={`m-invalid-${row.rowNumber}-${idx}`} className="rounded-2xl border border-destructive/30 bg-destructive/5 p-3.5 text-xs space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-muted-foreground">সারি {bn(row.rowNumber)}: {row.name || "—"}</p>
                  <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive">
                    {row.reason}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= 768px) */}
          <div className="hidden overflow-x-auto rounded-2xl border border-border md:block">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-border/70 bg-secondary/60 text-xs text-secondary-foreground">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">সারি</th>
                  <th className="px-3.5 py-2.5 font-medium">নাম</th>
                  <th className="px-3.5 py-2.5 font-medium">শ্রেণি</th>
                  <th className="px-3.5 py-2.5 font-medium">অভিভাবকের ফোন</th>
                  <th className="px-3.5 py-2.5 font-medium">আবাসিক অবস্থা</th>
                  <th className="px-3.5 py-2.5 font-medium">অবস্থা</th>
                  <th className="px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {validRows.map((row, idx) => (
                  <tr key={`valid-${row.rowNumber}-${idx}`}>
                    <td className="px-3.5 py-2.5 text-muted-foreground">{bn(row.rowNumber)}</td>
                    <td className="px-3.5 py-2.5 font-medium text-foreground">{row.name}</td>
                    <td className="px-3.5 py-2.5 text-muted-foreground">{row.class_name}</td>
                    <td className="px-3.5 py-2.5 text-muted-foreground">{row.parent_phone || "—"}</td>
                    <td className="px-3.5 py-2.5">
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
                    <td className="px-3.5 py-2.5">
                      <span className="inline-flex rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        বৈধ
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => removeValidRow(idx)}
                        aria-label="সারি বাদ দিন"
                        className="rounded-lg p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}

                {invalidRows.map((row, idx) => (
                  <tr key={`invalid-${row.rowNumber}-${idx}`} className="bg-destructive/5">
                    <td className="px-3.5 py-2.5 text-muted-foreground">{bn(row.rowNumber)}</td>
                    <td className="px-3.5 py-2.5 text-muted-foreground">{row.name || "—"}</td>
                    <td className="px-3.5 py-2.5 text-muted-foreground">{row.class_name || "—"}</td>
                    <td className="px-3.5 py-2.5 text-muted-foreground">{row.parent_phone || "—"}</td>
                    <td className="px-3.5 py-2.5 text-muted-foreground">
                      {row.residential_status ? "আবাসিক" : "অনাবাসিক"}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
                        {row.reason}
                      </span>
                    </td>
                    <td className="px-2 py-2.5" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
