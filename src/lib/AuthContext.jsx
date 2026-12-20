import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { createContext, useContext, useEffect, useMemo } from "react";
import { auth, isFirebaseConfigured } from "@/lib/firebase";

function formatFirebaseUser(fbUser) {
  if (!fbUser) return null;
  return {
    id: fbUser.uid,
    uid: fbUser.uid,
    email: fbUser.email || "",
    full_name: fbUser.displayName || "",
    displayName: fbUser.displayName || "",
    photoURL: fbUser.photoURL || "",
    emailVerified: fbUser.emailVerified,
  };
}

let initialAuthPromise = null;

export function waitForCurrentUser() {
  if (!isFirebaseConfigured || !auth) return Promise.resolve(null);
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!initialAuthPromise) {
    initialAuthPromise = new Promise((resolve) => {
      const unsub = onAuthStateChanged(
        auth,
        (fbUser) => {
          unsub();
          resolve(fbUser);
        },
        () => {
          unsub();
          resolve(null);
        }
      );
    });
  }
  return initialAuthPromise;
}

export const authQuery = queryOptions({
  queryKey: ["auth", "me"],
  queryFn: async () => {
    if (!isFirebaseConfigured || !auth) return { user: null, error: null };
    const fbUser = await waitForCurrentUser();
    return { user: formatFirebaseUser(fbUser), error: null };
  },
  staleTime: Infinity,
  retry: false,
});

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(authQuery);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return undefined;
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      queryClient.setQueryData(authQuery.queryKey, {
        user: formatFirebaseUser(fbUser),
        error: null,
      });
    });
    return () => unsub();
  }, [queryClient]);

  const value = useMemo(
    () => ({
      user: data?.user ?? null,
      isAuthenticated: !!data?.user,
      isLoadingAuth: isPending,
      authError:
        data?.error ??
        (error ? { type: "unknown", message: error.message ?? "সেশন লোড করা যায়নি" } : null),
      refresh: async () => {
        if (!isFirebaseConfigured || !auth) return { user: null, error: null };
        const fresh = { user: formatFirebaseUser(auth.currentUser), error: null };
        queryClient.setQueryData(authQuery.queryKey, fresh);
        return fresh;
      },
      logout: async () => {
        queryClient.setQueryData(authQuery.queryKey, { user: null, error: null });
        queryClient.clear();
        if (isFirebaseConfigured && auth) {
          await signOut(auth).catch(() => {});
        }
        window.location.href = "/login";
      },
      navigateToLogin: () => {
        const returnTo = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.href = `/login?returnTo=${returnTo}`;
      },
    }),
    [data, error, isPending, queryClient]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
