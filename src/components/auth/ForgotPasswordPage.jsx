import { sendPasswordResetEmail } from "firebase/auth";
import { ArrowLeft, Mail } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthLink, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeReturnTo } from "@/lib/authReturnTo";
import { auth } from "@/lib/firebase";

export function ForgotPasswordPage() {
  const returnTo = safeReturnTo();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch {
      // Same generic outcome so email existence is not leaked
    } finally {
      setBusy(false);
      setSent(true);
    }
  }

  return (
    <AuthLayout icon={Mail} title="পাসওয়ার্ড রিসেট" subtitle="রিসেট করার লিংক আপনার ইমেইলে পাঠানো হবে">
      {sent ? (
        <p className="text-center text-sm text-foreground">
          এই ইমেইলে কোনো অ্যাকাউন্ট থাকলে অল্প সময়ের মধ্যেই পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="forgot-email">ইমেইল ঠিকানা</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                autoFocus
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 pl-10"
                required
              />
            </div>
          </div>
          <SubmitButton busy={busy} busyLabel="পাঠানো হচ্ছে...">
            রিসেট লিংক পাঠান
          </SubmitButton>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        <AuthLink to="/login" returnTo={returnTo}>
          <ArrowLeft className="mr-1 inline h-3 w-3" aria-hidden="true" />
          লগইন পাতায় ফিরুন
        </AuthLink>
      </p>
    </AuthLayout>
  );
}
