import { useEffect, useRef } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import NoOrganization from "@/components/NoOrganization";
import { useOrg } from "@/lib/OrgContext";

export const FORBIDDEN_TEXT = "এই পেজে আপনার অনুমতি নেই";

export default function RequireAdmin({ children }) {
  const { organization, role } = useOrg();
  const navigate = useNavigate();
  const notified = useRef(false);

  const denied = Boolean(organization && role !== "admin");

  useEffect(() => {
    if (!denied) return undefined;
    if (!notified.current) {
      notified.current = true;
      toast.error(FORBIDDEN_TEXT);
    }
    const timer = setTimeout(() => {
      navigate({ to: "/", replace: true });
    }, 1200);
    return () => clearTimeout(timer);
  }, [denied, navigate]);

  if (!organization) return <NoOrganization />;

  if (denied) {
    return (
      <div className="mx-auto max-w-md py-12">
        <div role="alert" className="card-soft px-6 py-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <ShieldAlert className="h-7 w-7" strokeWidth={1.7} />
          </span>
          <h1 className="mt-4 font-display text-2xl text-foreground">{FORBIDDEN_TEXT}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            ড্যাশবোর্ডে ফিরে যাওয়া হচ্ছে...
          </p>
          <Link
            to="/"
            replace
            className="mt-6 inline-flex items-center justify-center rounded-2xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            ড্যাশবোর্ডে যান
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
