import { Outlet, createRootRoute } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";

export const Route = createRootRoute({
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  component: RootComponent,
});

function FirebaseConfigMissingBanner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-300 bg-card p-6 shadow-sm space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-foreground">Firebase কনফিগারেশন পাওয়া যায়নি</h1>
          <p className="text-sm text-muted-foreground">
            মাদরাসাকোর চালু করতে Netlify অথবা লোকাল <code>.env</code> ফাইলে নিচের Environment Variable গুলো যোগ করুন এবং সাইটটি পুনরায় ডিপ্লয় করুন:
          </p>
        </div>
        <pre className="rounded-xl bg-muted p-4 text-xs overflow-x-auto text-foreground leading-relaxed">
{`VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...`}
        </pre>
        <p className="text-xs text-muted-foreground">
          Firebase Console → Project Settings → General → Your apps (Web app) থেকে এই মানগুলো পাওয়া যাবে।
        </p>
      </div>
    </div>
  );
}

function RootComponent() {
  if (!isFirebaseConfigured) {
    return (
      <>
        <FirebaseConfigMissingBanner />
        <Toaster />
      </>
    );
  }
  return (
    <AuthProvider>
      <Outlet />
      <Toaster />
    </AuthProvider>
  );
}
