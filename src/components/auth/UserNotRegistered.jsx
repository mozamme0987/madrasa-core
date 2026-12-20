import { UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { AuthLayout } from "./AuthLayout";

// Signed in to Base44, but not a user of this app (invite-only apps).
export function UserNotRegistered() {
  const { logout } = useAuth();
  return (
    <AuthLayout icon={UserX} title="প্রবেশের অনুমতি নেই" subtitle="আপনার অ্যাকাউন্টটি এই অ্যাপে নিবন্ধিত নয়।">
      <p className="mb-6 text-center text-sm text-foreground">অ্যাপ মালিকের কাছ থেকে আমন্ত্রণ নিন, অথবা অন্য অ্যাকাউন্ট দিয়ে লগইন করুন।</p>
      <Button variant="outline" className="h-12 w-full font-medium" onClick={logout}>
        লগআউট করুন
      </Button>
    </AuthLayout>
  );
}
