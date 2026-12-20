import { Link } from "@tanstack/react-router";
import { confirmPasswordReset } from "firebase/auth";
import { AlertTriangle, Lock } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { friendlyError } from "@/lib/errors";
import { auth } from "@/lib/firebase";

export function ResetPasswordPage() {
  const params = new URLSearchParams(window.location.search);
  const oobCode = params.get("oobCode") || params.get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।");
      return;
    }
    if (password !== confirm) {
      setError("পাসওয়ার্ড দুটি মিলছে না।");
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset(auth, oobCode, password);
      window.location.href = "/login";
    } catch (err) {
      setError(friendlyError(err, "পাসওয়ার্ড পরিবর্তন করা যায়নি। নতুন রিসেট লিংক নিন।"));
      setBusy(false);
    }
  }

  if (!oobCode) {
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
        <p className="text-center text-sm text-foreground">
          আপনার ব্যবহৃত লিংকটি অসম্পূর্ণ মনে হচ্ছে। অনুগ্রহ করে নতুন করে পাসওয়ার্ড রিসেট ইমেইল নিন।
        </p>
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
            <Input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              autoFocus
              placeholder="কমপক্ষে ৬ অক্ষর"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 pl-10"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="reset-confirm">পাসওয়ার্ড নিশ্চিত করুন</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="reset-confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="h-12 pl-10"
              required
            />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel="পরিবর্তন হচ্ছে...">
          পাসওয়ার্ড পরিবর্তন করুন
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
