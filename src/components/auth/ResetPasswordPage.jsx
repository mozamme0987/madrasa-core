import { Link } from "@tanstack/react-router";
import { AlertTriangle, Lock } from "lucide-react";
import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { useAppInfo } from "@/components/auth/MfaParts";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { BreachedPasswordNote, PasswordRequirements } from "@/components/auth/PasswordPolicy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { passwordErrorMessage, passwordRules, UNMET_POLICY_MESSAGE } from "@/lib/passwordPolicy";

// The /reset-password page; the reset email links here with ?token=.
export function ResetPasswordPage() {
  // Read raw: the router's search parser would turn an all-digit token into a number.
  const token = new URLSearchParams(window.location.search).get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [breachedNote, setBreachedNote] = useState(false);
  const rules = passwordRules(useAppInfo()?.password_policy, password);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!rules.every((rule) => rule.met)) {
      setError(UNMET_POLICY_MESSAGE);
      return;
    }
    if (password !== confirm) {
      setError("পাসওয়ার্ড দুটি মিলছে না।");
      return;
    }
    setBusy(true);
    try {
      const result = await base44.auth.resetPassword({ resetToken: token, newPassword: password });
      if (result?.password_breached) {
        setBreachedNote(true);
        setBusy(false);
        return;
      }
      window.location.href = "/login";
    } catch (err) {
      setError(passwordErrorMessage(err, rules, "পাসওয়ার্ড পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।"));
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout
        icon={AlertTriangle}
        title="অকার্যকর রিসেট লিংক"
        subtitle="পাসওয়ার্ড রিসেট লিংকটি পাওয়া যায়নি বা মেয়াদ শেষ হয়েছে"
        footer={
          <Link to="/forgot-password" className="font-medium text-primary hover:underline">
            নতুন লিংক নিন
          </Link>
        }
      >
        <p className="text-center text-sm text-foreground">আপনার ব্যবহৃত লিংকটি অসম্পূর্ণ মনে হচ্ছে। অনুগ্রহ করে নতুন করে পাসওয়ার্ড রিসেট ইমেইল নিন।</p>
      </AuthLayout>
    );
  }
  if (breachedNote) {
    return (
      <AuthLayout icon={Lock} title="পাসওয়ার্ড আপডেট হয়েছে" subtitle="এখন নতুন পাসওয়ার্ড দিয়ে লগইন করতে পারবেন">
        <BreachedPasswordNote />
        <Button className="h-12 w-full font-medium" onClick={() => { window.location.href = "/login"; }}>
          লগইন পাতায় যান
        </Button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout icon={Lock} title="নতুন পাসওয়ার্ড" subtitle="নিচে আপনার নতুন পাসওয়ার্ড লিখুন">
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="reset-password">নতুন পাসওয়ার্ড</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="reset-password" type="password" autoComplete="new-password" autoFocus placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-10" aria-describedby={rules.length ? "reset-password-requirements" : undefined} required />
          </div>
          <PasswordRequirements id="reset-password-requirements" rules={rules} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="reset-confirm">পাসওয়ার্ড নিশ্চিত করুন</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="reset-confirm" type="password" autoComplete="new-password" placeholder="••••••••" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-12 pl-10" required />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel="পরিবর্তন হচ্ছে...">
          পাসওয়ার্ড পরিবর্তন করুন
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
