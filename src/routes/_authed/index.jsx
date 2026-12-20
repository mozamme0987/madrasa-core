import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileBarChart,
  Loader2,
  Plus,
  Sparkles,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import StatCard from "@/components/dashboard/StatCard";
import FeeList from "@/components/dashboard/FeeList";
import HifzList from "@/components/dashboard/HifzList";
import NoOrganization from "@/components/NoOrganization";
import { useOrg } from "@/lib/OrgContext";
import { bn, bnCurrency, bnDate, bnMonth, currentMonth } from "@/lib/bn";
import { friendlyError } from "@/lib/errors";
import { getDashboardData } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/")({
  component: DashboardPage,
});

const ADMIN_QUICK_ACTIONS = [
  { to: "/students", label: "শিক্ষার্থী যোগ করুন", icon: Users },
  { to: "/fees/entry", label: "ফি এন্ট্রি", icon: Wallet },
  { to: "/hifz/entry", label: "হিফজ এন্ট্রি", icon: BookOpen },
  { to: "/reports", label: "রিপোর্ট", icon: FileBarChart },
];

const TEACHER_QUICK_ACTIONS = [
  { to: "/students", label: "শিক্ষার্থী তালিকা", icon: Users },
  { to: "/hifz/entry", label: "হিফজ এন্ট্রি", icon: BookOpen },
];

const EMPTY_STATE = {
  studentCount: 0,
  collected: 0,
  due: 0,
  dueCount: 0,
  memorized: 0,
  hifzAvgPercent: 0,
  recentFees: [],
  recentHifz: [],
};

function DashboardPage() {
  const { organization, role } = useOrg();
  const isAdmin = role === "admin";
  const loadDashboard = useServerFn(getDashboardData);
  const month = currentMonth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [state, setState] = useState(EMPTY_STATE);
  const [welcomeBanner, setWelcomeBanner] = useState(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("onboarding_success");
      if (!raw) return;
      sessionStorage.removeItem("onboarding_success");
      const info = JSON.parse(raw);
      setWelcomeBanner(info);
      toast.success("মাদ্রাসার সেটআপ সফলভাবে সম্পন্ন হয়েছে!", {
        description: info?.orgName
          ? `${info.orgName} এখন ব্যবহারের জন্য প্রস্তুত।`
          : "এখন আপনার ড্যাশবোর্ড থেকে সব কিছু পরিচালনা করতে পারবেন।",
      });
    } catch {
      sessionStorage.removeItem("onboarding_success");
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!organization) {
      setLoading(false);
      return undefined;
    }
    (async () => {
      setLoading(true);
      setLoadError("");
      try {
        const data = await loadDashboard({ data: { month } });
        if (!active) return;
        setState({
          studentCount: data.studentCount ?? 0,
          collected: data.collected ?? 0,
          due: data.due ?? 0,
          dueCount: data.dueCount ?? 0,
          memorized: data.memorized ?? 0,
          hifzAvgPercent: data.hifzAvgPercent ?? 0,
          recentFees: data.recentFees ?? [],
          recentHifz: data.recentHifz ?? [],
        });
      } catch (err) {
        if (!active) return;
        const msg = friendlyError(err, "ড্যাশবোর্ডের তথ্য লোড করা যায়নি।");
        setLoadError(msg);
        toast.error(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [organization, month, loadDashboard]);

  if (!organization) return <NoOrganization />;

  const stats = isAdmin
    ? [
        {
          label: "মোট শিক্ষার্থী",
          value: bn(state.studentCount),
          note: "সক্রিয় তালিকা",
          icon: Users,
          tone: "primary",
        },
        {
          label: "এই মাসে সংগ্রহ",
          value: bnCurrency(state.collected),
          note: bnMonth(month),
          icon: Wallet,
          tone: "emerald",
        },
        {
          label: "মোট বকেয়া",
          value: bnCurrency(state.due),
          note: `${bn(state.dueCount)} টি রেকর্ড`,
          icon: CheckCircle2,
          tone: "amber",
        },
        {
          label: "হিফজ অগ্রগতি",
          value: `${bn(state.hifzAvgPercent)}%`,
          note: `গড় · মোট ${bn(state.memorized)} প্যারা`,
          icon: BookOpen,
          tone: "teal",
        },
      ]
    : [
        {
          label: "মোট শিক্ষার্থী",
          value: bn(state.studentCount),
          note: "শুধুমাত্র দেখার অনুমতি",
          icon: Users,
          tone: "primary",
        },
        {
          label: "হিফজ অগ্রগতি",
          value: `${bn(state.hifzAvgPercent)}%`,
          note: `গড় · মোট ${bn(state.memorized)} প্যারা`,
          icon: BookOpen,
          tone: "teal",
        },
      ];

  const quickActions = isAdmin ? ADMIN_QUICK_ACTIONS : TEACHER_QUICK_ACTIONS;

  return (
    <div className="space-y-6 sm:space-y-8">
      {welcomeBanner && (
        <div
          role="status"
          className="card-soft flex items-start justify-between gap-3 border-primary/30 bg-primary/5 px-5 py-4"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">
                অভিনন্দন! আপনার মাদ্রাসার সেটআপ সম্পন্ন হয়েছে
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {bn(welcomeBanner.categoryCount ?? 0)}টি ফি বিভাগ এবং {bn(welcomeBanner.studentCount ?? 0)} জন শিক্ষার্থী যুক্ত হয়েছে।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWelcomeBanner(null)}
            aria-label="বার্তা বন্ধ করুন"
            className="rounded-lg p-1 text-muted-foreground hover:bg-card hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground sm:text-sm">
            {bnDate(new Date())}
          </p>
          <h1 className="mt-1.5 font-display text-2xl text-foreground sm:text-3xl">
            আসসালামু আলাইকুম, {organization.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isAdmin
              ? "আপনার মাদ্রাসার সামগ্রিক সারসংক্ষেপ"
              : "শিক্ষক প্যানেল — শিক্ষার্থী তালিকা ও হিফজ রেকর্ড পরিচালনা"}
          </p>
        </div>
        <Link
          to={isAdmin ? "/students/new" : "/hifz/entry"}
          className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
        >
          <Plus className="h-4 w-4" />
          {isAdmin ? "নতুন শিক্ষার্থী" : "হিফজ এন্ট্রি"}
        </Link>
      </div>

      {loadError && (
        <div
          role="alert"
          className="card-soft flex flex-wrap items-center justify-between gap-3 border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-secondary"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      {/* Top Section — Summary Cards */}
      <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${isAdmin ? "lg:grid-cols-4" : "lg:grid-cols-2"}`}>
        {stats.map((stat) => (
          <StatCard
            key={stat.label}
            {...stat}
            value={loading ? "—" : stat.value}
            note={loading ? "লোড হচ্ছে..." : stat.note}
          />
        ))}
      </div>

      {/* Middle Section — Quick Actions */}
      <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 ${isAdmin ? "lg:grid-cols-4" : ""}`}>
        {quickActions.map((action) => (
          <Link
            key={action.to}
            to={action.to}
            className="card-soft group flex items-center justify-between gap-3 px-4 py-4 transition-colors hover:border-primary/40"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-secondary text-primary">
                <action.icon className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <span className="truncate text-sm font-medium text-foreground">{action.label}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
          </Link>
        ))}
      </div>

      {/* Bottom Section — Recent Activity */}
      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
        </div>
      ) : isAdmin ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <FeeList items={state.recentFees} />
          <HifzList items={state.recentHifz} />
        </div>
      ) : (
        <HifzList items={state.recentHifz} />
      )}
    </div>
  );
}
