import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import OnboardingTour from "@/components/OnboardingTour";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { to: "/", label: "ড্যাশবোর্ড", icon: LayoutDashboard, adminOnly: false },
  { to: "/students", label: "শিক্ষার্থী", icon: Users, adminOnly: false },
  { to: "/hifz", label: "হিফজ", icon: BookOpen, adminOnly: false },
  { to: "/fees", label: "ফি", icon: Wallet, adminOnly: true },
  { to: "/reports", label: "রিপোর্ট", icon: FileBarChart, adminOnly: true },
  { to: "/settings", label: "সেটিংস", icon: Settings, adminOnly: true },
];

const inactiveLink = "text-primary-foreground/75 hover:bg-white/10 hover:text-white";
const activeLink = "bg-white/15 text-white";

function Brand({ onClick }) {
  return (
    <Link to="/" onClick={onClick} className="flex items-center gap-3">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-foreground/15 text-primary-foreground">
        <GraduationCap className="h-6 w-6" />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-xl text-primary-foreground">মাদরাসাকোর</span>
        <span className="block text-[11px] tracking-wide text-primary-foreground/60">
          মাদরাসা ব্যবস্থাপনা
        </span>
      </span>
    </Link>
  );
}

export default function Layout({ children, orgName, role }) {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = role === "admin";
  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const roleLabel = role === "admin" ? "অ্যাডমিন" : role === "teacher" ? "শিক্ষক" : null;

  return (
    <div className="min-h-screen bg-background lg:flex">
      {/* Desktop Sidebar — sticky (not fixed) so tall pages and full-page screenshots never duplicate menu items */}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col justify-between overflow-y-auto bg-primary px-5 py-8 lg:flex">
        <div>
          <Brand />
          <nav className="mt-10 space-y-1">
            {visibleNav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/" }}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  inactiveLink
                )}
                activeProps={{ className: activeLink }}
              >
                <item.icon className="h-4.5 w-4.5" strokeWidth={1.8} />
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="rounded-2xl bg-white/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] uppercase tracking-wider text-primary-foreground/55">
              প্রতিষ্ঠান
            </p>
            {roleLabel && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                {roleLabel}
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-primary-foreground">
            {orgName || "মাদরাসা"}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-primary-foreground/55">{user?.email}</p>
          <button
            type="button"
            onClick={() => logout()}
            className="mt-3 flex items-center gap-2 text-xs text-primary-foreground/70 transition-colors hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            লগআউট
          </button>
        </div>
      </aside>

      {/* Mobile Hamburger Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="নেভিগেশন মেনু">
          <button
            type="button"
            aria-label="মেনু বন্ধ করুন"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[82vw] flex-col justify-between bg-primary px-5 py-6 shadow-2xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <Brand onClick={() => setMobileMenuOpen(false)} />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="বন্ধ করুন"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-primary-foreground hover:bg-white/20"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="mt-8 space-y-1.5">
                {visibleNav.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    activeOptions={{ exact: item.to === "/" }}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-colors",
                      inactiveLink
                    )}
                    activeProps={{ className: activeLink }}
                  >
                    <item.icon className="h-5 w-5" strokeWidth={1.8} />
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>

            <div className="rounded-2xl bg-white/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-primary-foreground/60">প্রতিষ্ঠান</p>
                {roleLabel && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                    {roleLabel}
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-primary-foreground">
                {orgName || "মাদরাসা"}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-primary-foreground/60">{user?.email}</p>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white/15 py-2 text-xs font-medium text-white hover:bg-white/25"
              >
                <LogOut className="h-3.5 w-3.5" />
                লগআউট
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area — full width */}
      <div className="min-w-0 flex-1 overflow-x-hidden">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border/70 bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="মেনু খুলুন"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-sm"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="font-display text-lg text-foreground">মাদরাসাকোর</span>
            </Link>
          </div>
          {roleLabel && (
            <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-secondary-foreground">
              {roleLabel}
            </span>
          )}
        </header>

        <main className="w-full px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pb-16 lg:pt-8">
          {children}
        </main>
      </div>

      {/* 3-Step First-Time Onboarding Tour */}
      <OnboardingTour enabled={Boolean(orgName)} />
    </div>
  );
}
