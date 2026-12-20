import { Check, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const ARABIC_STATUS_META = {
  empty: {
    label: "খালি",
    className: "border-border bg-muted text-muted-foreground",
  },
  ai_suggested: {
    label: "AI প্রস্তাব",
    className:
      "border-amber-400/60 bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  },
  verified: {
    label: "যাচাই করা হয়েছে",
    className:
      "border-emerald-400/60 bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200",
  },
  manual: {
    label: "ম্যানুয়ালি লেখা",
    className:
      "border-sky-400/60 bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200",
  },
};

export function ArabicStatusBadge({ status }) {
  const meta = ARABIC_STATUS_META[status] || ARABIC_STATUS_META.empty;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

/**
 * Reusable Arabic name row:
 * - Always renders the "আরবি নাম প্রস্তাব করুন" button next to each Arabic name field.
 * - Shows a helpful Bengali note if Bengali/English names aren't filled yet.
 * - Shows "ঠিক আছে" confirm button when status is "ai_suggested".
 * - Typing manually sets status to "manual" (or "empty" when cleared).
 */
export default function ArabicNameField({
  id,
  label,
  value,
  status,
  suggesting,
  disabled,
  note,
  onChangeValue,
  onVerify,
  onSuggest,
}) {
  const effectiveStatus = !String(value ?? "").trim() ? "empty" : status || "manual";

  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor={id} className="text-sm font-medium text-foreground">
            {label}
          </Label>
          <ArabicStatusBadge status={effectiveStatus} />
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || suggesting}
          onClick={onSuggest}
          className="h-8 w-full gap-1.5 rounded-xl border-amber-400/50 bg-amber-50/70 text-xs font-medium text-amber-900 hover:bg-amber-100 sm:w-auto dark:bg-amber-950/30 dark:text-amber-200"
        >
          {suggesting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              প্রস্তাব আনা হচ্ছে...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              আরবি নাম প্রস্তাব করুন
            </>
          )}
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          id={id}
          dir="rtl"
          lang="ar"
          type="text"
          value={value}
          disabled={disabled || suggesting}
          onChange={(e) => onChangeValue(e.target.value)}
          placeholder="الاسم بالعربية (ঐচ্ছিক)"
          className="h-11 bg-card text-right text-base"
        />

        {effectiveStatus === "ai_suggested" && (
          <Button
            type="button"
            size="sm"
            disabled={disabled || suggesting}
            onClick={onVerify}
            className="h-11 w-full shrink-0 gap-1.5 rounded-xl bg-emerald-600 px-4 text-white hover:bg-emerald-700 sm:w-auto"
          >
            <Check className="h-4 w-4" />
            ঠিক আছে
          </Button>
        )}
      </div>

      {note && (
        <p role="status" className="text-xs text-muted-foreground">
          {note}
        </p>
      )}
    </div>
  );
}
