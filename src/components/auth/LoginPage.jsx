import { signInWithEmailAndPassword } from "firebase/auth";
import { Lock, LogIn, Mail } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, AuthLink, GoogleButton, OrDivider, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeReturnTo } from "@/lib/authReturnTo";
import { friendlyError } from "@/lib/errors";
import { auth } from "@/lib/firebase";

export function LoginPage() {
  const returnTo = safeReturnTo();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      window.location.href = returnTo;
    } catch (err) {
      setError(friendlyError(err, "ইমেইল বা পাসওয়ার্ড সঠিক নয়।"));
      setBusy(false);
    }
  }

  return (
    <AuthLayout icon={LogIn} title="স্বাগতম" subtitle="আপনার অ্যাকাউন্টে লগইন করুন">
      <GoogleButton returnTo={returnTo} onError={setError} disabled={busy} />
      <OrDivider />
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="login-email">ইমেইল</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="login-email"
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
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">পাসওয়ার্ড</Label>
            <AuthLink to="/forgot-password" returnTo={returnTo} className="text-xs text-primary hover:underline">
              পাসওয়ার্ড ভুলে গেছেন?
            </AuthLink>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 pl-10"
              required
            />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel="লগইন হচ্ছে...">
          লগইন করুন
        </SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        অ্যাকাউন্ট নেই?{" "}
        <AuthLink to="/register" returnTo={returnTo}>
          অ্যাকাউন্ট খুলুন
        </AuthLink>
      </p>
    </AuthLayout>
  );
}
