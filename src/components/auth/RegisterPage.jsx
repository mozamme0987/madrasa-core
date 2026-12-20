import { Building2, Lock, Mail, UserPlus } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { MfaFlow } from "@/components/auth/MfaFlow";
import { MfaScreen, useAppInfo } from "@/components/auth/MfaParts";
import { BreachedPasswordNote, PasswordRequirements } from "@/components/auth/PasswordPolicy";
import { AuthError, AuthLink, GoogleButton, OrDivider, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { getAppParams } from "@/lib/app-params";
import { passwordErrorMessage, passwordRules, UNMET_POLICY_MESSAGE } from "@/lib/passwordPolicy";
import { safeReturnTo } from "@/lib/authReturnTo";
import { createOrganization } from "@/lib/server-fns";

// On a private app a new address becomes an access request: the proven code confirms it for the owner.
async function submitAccessRequest(confirmationToken) {
  const { appId } = getAppParams();
  if (!/^[a-f0-9]{24}$/i.test(appId)) throw new Error("অবৈধ অ্যাপ আইডি");
  const response = await fetch(`/api/apps/${appId}/access-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirmation_token: confirmationToken }),
  });
  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({}));
    throw new Error(detail || "অনুমতির অনুরোধ পাঠানো যায়নি। আবার চেষ্টা করুন।");
  }
}

const isAlreadyVerified = (err) => err?.status === 400 && /already verified/i.test(err?.message ?? "");

/**
 * The /register page: register → OTP → verifyOtp → setToken. Registration alone
 * does not sign the user in (the account is unverified), so the code step is never
 * skipped and loginViaEmailPassword is never called right after register.
 */
export function RegisterPage() {
  const returnTo = safeReturnTo();
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [step, setStep] = useState("form");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState(null);
  // Kept once the code is spent, so a failed submit retries only the submit.
  const [confirmationToken, setConfirmationToken] = useState(null);
  const [breached, setBreached] = useState(false);
  const rules = passwordRules(useAppInfo()?.password_policy, password);
  const createOrg = useServerFn(createOrganization);

  async function setupOrganization() {
    const name = (orgName.trim() || sessionStorage.getItem("pending_org_name") || "").trim();
    if (name.length < 2) return;
    try {
      // Creates the Organization, links the user as admin in Memberships,
      // seeds default fee categories, and sets User.organization_id.
      await createOrg({ data: { name } });
      sessionStorage.removeItem("pending_org_name");
    } catch {
      // Keep pending_org_name so /onboarding can complete or display the organization.
    }
  }

  async function register(e) {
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
    if (orgName.trim().length < 2) {
      setError("প্রতিষ্ঠানের নাম লিখুন।");
      return;
    }
    sessionStorage.setItem("pending_org_name", orgName.trim());
    setBusy(true);
    try {
      const result = await base44.auth.register({ email, password });
      setBreached(Boolean(result?.password_breached));
      setStep("otp");
    } catch (err) {
      setError(passwordErrorMessage(err, rules, "নিবন্ধন করা যায়নি। আবার চেষ্টা করুন।"));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (confirmationToken) {
        await submitAccessRequest(confirmationToken);
        setStep("access_requested");
        setBusy(false);
        return;
      }
      const result = await base44.auth.verifyOtp({ email, otpCode });
      if (result?.mfa_required) {
        setMfaChallenge(result);
        return;
      }
      if (result?.pending_approval) {
        setConfirmationToken(result.confirmation_token);
        await submitAccessRequest(result.confirmation_token);
        setStep("access_requested");
        setBusy(false);
        return;
      }
      if (result?.access_token) {
        base44.auth.setToken(result.access_token);
        await setupOrganization();
      }
      // Verified, with a breach warning the user hasn't seen yet: they read it before going on.
      if (result?.password_breached && !breached) {
        setStep("verified_with_note");
        setBusy(false);
        return;
      }
      window.location.href = "/onboarding";
    } catch (err) {
      // Verified server-side but the answer never arrived: the code is spent and
      // there is no token, so the only way forward is a normal sign-in.
      if (isAlreadyVerified(err)) setStep("already_verified");
      else setError(err.message || "কোডটি সঠিক নয়।");
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    setConfirmationToken(null);
    try {
      await base44.auth.resendOtp(email);
      toast("কোড পাঠানো হয়েছে", { description: "নতুন কোডের জন্য ইমেইল দেখুন।" });
    } catch (err) {
      if (isAlreadyVerified(err)) setStep("already_verified");
      else setError(err.message || "নতুন কোড পাঠানো যায়নি। আবার চেষ্টা করুন।");
    }
  }

  // The account is verified; the second sign-in step replaces the whole page and finishes signing in.
  if (mfaChallenge) return <MfaScreen><MfaFlow challenge={mfaChallenge} returnTo="/onboarding" /></MfaScreen>;

  if (step === "access_requested") {
    return (
      <AuthLayout icon={UserPlus} title="অনুমতি চাওয়া হয়েছে" subtitle={`অ্যাপের মালিক অনুমোদন দিলে ${email} ঠিকানায় ইমেইল যাবে।`}>
        <AuthLink to="/login" returnTo={returnTo} className="block text-center text-sm font-medium text-primary hover:underline">
          লগইন পাতায় ফিরুন
        </AuthLink>
      </AuthLayout>
    );
  }

  if (step === "already_verified") {
    return (
      <AuthLayout icon={UserPlus} title="অ্যাকাউন্ট খুলুন" subtitle="শুরু করতে নিবন্ধন করুন">
        <p className="mb-4 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{email}</span> ইতিমধ্যে যাচাই করা হয়েছে। চালিয়ে যেতে লগইন করুন।
        </p>
        <AuthLink to="/login" returnTo={returnTo} className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90">
          লগইন করুন
        </AuthLink>
      </AuthLayout>
    );
  }

  if (step === "verified_with_note") {
    return (
      <AuthLayout icon={UserPlus} title="ইমেইল যাচাই সম্পন্ন" subtitle="আপনার অ্যাকাউন্ট প্রস্তুত">
        <BreachedPasswordNote />
        <Button className="h-12 w-full font-medium" onClick={() => { window.location.href = "/onboarding"; }}>
          চালিয়ে যান
        </Button>
      </AuthLayout>
    );
  }

  if (step === "otp") {
    return (
      <AuthLayout icon={UserPlus} title="ইমেইল যাচাই করুন" subtitle="৬ সংখ্যার কোডটি লিখুন">
        <form onSubmit={verify}>
          <p className="mb-4 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{email}</span> ঠিকানায় ৬ সংখ্যার একটি কোড পাঠানো হয়েছে।
          </p>
          <AuthError>{error}</AuthError>
          {breached && <BreachedPasswordNote />}
          {/* Codes read left-to-right in every language, also on an RTL page. */}
          <div dir="ltr" className="mb-6 flex justify-center">
            <InputOTP maxLength={6} value={otpCode} onChange={setOtpCode} autoFocus autoComplete="one-time-code">
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          <SubmitButton busy={busy} busyLabel="যাচাই হচ্ছে..." disabled={busy || otpCode.length < 6}>
            যাচাই করুন
          </SubmitButton>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            কোড পাননি?{" "}
            <button type="button" onClick={resend} className="font-medium text-primary hover:underline">
              আবার পাঠান
            </button>
          </p>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout icon={UserPlus} title="অ্যাকাউন্ট খুলুন" subtitle="মাদরাসার নাম দিয়ে শুরু করুন">
      <GoogleButton returnTo={returnTo} onError={setError} />
      <OrDivider />
      <AuthError>{error}</AuthError>
      <form onSubmit={register} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="register-org">প্রতিষ্ঠানের নাম</Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-org" type="text" autoFocus placeholder="যেমন: দারুল উলুম হিফজ মাদরাসা" value={orgName} onChange={(e) => setOrgName(e.target.value)} className="h-12 pl-10" disabled={busy} required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-email">ইমেইল</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 pl-10" disabled={busy} required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-password">পাসওয়ার্ড</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-password" type="password" autoComplete="new-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-10" disabled={busy} aria-describedby={rules.length ? "register-password-requirements" : undefined} required />
          </div>
          <PasswordRequirements id="register-password-requirements" rules={rules} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-confirm">পাসওয়ার্ড নিশ্চিত করুন</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-confirm" type="password" autoComplete="new-password" placeholder="••••••••" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-12 pl-10" disabled={busy} required />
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