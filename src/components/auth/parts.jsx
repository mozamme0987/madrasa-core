import { Link } from "@tanstack/react-router";
import { signInWithPopup } from "firebase/auth";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GoogleIcon } from "./GoogleIcon";
import { returnToSearch } from "@/lib/authReturnTo";
import { friendlyError } from "@/lib/errors";
import { ensureFirebase, googleProvider } from "@/lib/firebase";

export function AuthError({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
      {children}
    </div>
  );
}

export function SubmitButton({ busy, busyLabel, children, ...props }) {
  return (
    <Button type="submit" className="h-12 w-full font-medium" disabled={busy} {...props}>
      {busy ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

export function GoogleButton({ returnTo = "/", onError, onBeforeSignIn, disabled = false }) {
  const [busy, setBusy] = useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      className="mb-6 h-12 w-full text-sm font-medium"
      disabled={busy || disabled}
      onClick={async () => {
        onError?.("");
        onBeforeSignIn?.();
        setBusy(true);
        try {
          const { auth } = ensureFirebase();
          await signInWithPopup(auth, googleProvider);
          window.location.href = returnTo || "/";
        } catch (err) {
          onError?.(friendlyError(err, "Google দিয়ে লগইন করা যায়নি।"));
          setBusy(false);
        }
      }}
    >
      {busy ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          Google-এ সংযোগ হচ্ছে...
        </>
      ) : (
        <>
          <GoogleIcon className="mr-2 h-5 w-5" />
          Google দিয়ে চালিয়ে যান
        </>
      )}
    </Button>
  );
}

export function OrDivider() {
  return (
    <div className="relative mb-6">
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-card px-3 text-muted-foreground">অথবা</span>
      </div>
    </div>
  );
}

export function AuthLink({ to, returnTo, className = "font-medium text-primary hover:underline", children }) {
  return (
    <Link to={to} search={returnToSearch(returnTo)} className={className}>
      {children}
    </Link>
  );
}
