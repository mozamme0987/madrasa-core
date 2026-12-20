import { Link } from "@tanstack/react-router";
import { Building2 } from "lucide-react";

export default function NoOrganization() {
  return (
    <div className="card-soft mx-auto max-w-lg px-6 py-12 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Building2 className="h-7 w-7" strokeWidth={1.7} />
      </span>
      <h2 className="mt-4 font-display text-xl text-foreground">প্রতিষ্ঠান সেটআপ করুন</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
        শুরু করতে আপনার মাদরাসার নাম ও তথ্য যোগ করুন। এরপর শিক্ষার্থী ও ফি রেকর্ড করা যাবে।
      </p>
      <Link
        to="/onboarding"
        className="mt-6 inline-flex items-center justify-center rounded-2xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
      >
        সেটআপ শুরু করুন
      </Link>
    </div>
  );
}