import { createUserWithEmailAndPassword } from "firebase/auth";
import { Building2, Lock, Mail, UserPlus } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, AuthLink, GoogleButton, OrDivider, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeReturnTo } from "@/lib/authReturnTo";
import { friendlyError } from "@/lib/errors";
import { auth } from "@/lib/firebase";
import { createOrganization } from "@/lib/server-fns";

export function RegisterPage() {
  const returnTo = safeReturnTo();
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function register(e) {
    e.preventDefault();
    setError("");
    const trimmedOrg = orgName.trim();
    if (trimmedOrg.length < 2) {
      setError("প্রতিষ্ঠানের নাম কমপক্ষে ২ অক্ষরের হতে হবে।");
      return;
    }
    if (password.length < 6) {
      setError("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।");
      return;
    }
    if (password !== confirm) {
      setError("পাসওয়ার্ড দুটি মিলছে না।");
      return;
    }

    sessionStorage.setItem("pending_org_name", trimmedOrg);
    setBusy(true);
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
      try {
        await createOrganization({ name: trimmedOrg });
        sessionStorage.removeItem("pending_org_name");
      } catch {
        // Keep pending_org_name so /onboarding can finish organization setup
      }
      window.location.href = "/onboarding";
    } catch (err) {
      setError(friendlyError(err, "নিবন্ধন করা যায়নি। আবার চেষ্টা করুন।"));
      setBusy(false);
    }
  }

  return (
    <AuthLayout icon={UserPlus} title="অ্যাকাউন্ট খুলুন" subtitle="মাদরাসার নাম দিয়ে শুরু করুন">
      <GoogleButton
        returnTo="/onboarding"
        onError={setError}
        disabled={busy}
        onBeforeSignIn={() => {
          const trimmedOrg = orgName.trim();
          if (trimmedOrg.length >= 2) {
            sessionStorage.setItem("pending_org_name", trimmedOrg);
          }
        }}
      />
      <OrDivider />
      <AuthError>{error}</AuthError>
      <form onSubmit={register} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="register-org">প্রতিষ্ঠানের নাম</Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="register-org"
              type="text"
              autoFocus
              placeholder="যেমন: দারুল উলুম হিফজ মাদরাসা"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="h-12 pl-10"
              disabled={busy}
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-email">ইমেইল</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 pl-10"
              disabled={busy}
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-password">পাসওয়ার্ড</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              placeholder="কমপক্ষে ৬ অক্ষর"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 pl-10"
              disabled={busy}
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-confirm">পাসওয়ার্ড নিশ্চিত করুন</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="register-confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="h-12 pl-10"
              disabled={busy}
              required
            />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel="অ্যাকাউন্ট তৈরি হচ্ছে...">
          অ্যাকাউন্ট তৈরি করুন
        </SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        আগে থেকেই অ্যাকাউন্ট আছে?{" "}
        <AuthLink to="/login" returnTo={returnTo}>
          লগইন করুন
        </AuthLink>
      </p>
    </AuthLayout>
  );
}
