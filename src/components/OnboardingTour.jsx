import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, BookOpen, LayoutDashboard, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bn } from "@/lib/bn";
import { completeOnboardingTour, getTourStatus } from "@/lib/server-fns";

const STORAGE_KEY = "madrasacore_tour_done";

const TOUR_STEPS = [
  {
    title: "ড্যাশবোর্ড",
    message: "এখানে আপনার ড্যাশবোর্ড — সব সারসংক্ষেপ এখানে দেখুন",
    to: "/",
    icon: LayoutDashboard,
  },
  {
    title: "শিক্ষার্থী",
    message: "শিক্ষার্থী যোগ করুন এখান থেকে",
    to: "/students",
    icon: Users,
  },
  {
    title: "ফি ও হিফজ",
    message: "ফি এবং হিফজ এন্ট্রি করুন",
    to: "/hifz/entry",
    icon: BookOpen,
  },
];

export default function OnboardingTour({ enabled = true }) {
  const fetchStatus = useServerFn(getTourStatus);
  const saveDone = useServerFn(completeOnboardingTour);

  const [visible, setVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;

    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") return undefined;
    } catch {
      // Ignore storage access errors
    }

    (async () => {
      try {
        const res = await fetchStatus();
        if (!active) return;
        if (res?.completed) {
          try {
            localStorage.setItem(STORAGE_KEY, "1");
          } catch {
            // Ignore
          }
          return;
        }
        setVisible(true);
      } catch {
        // Keep tour non-blocking if status check fails
      }
    })();

    return () => {
      active = false;
    };
  }, [enabled, fetchStatus]);

  async function persistCompletion() {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore
    }
    try {
      await saveDone();
    } catch {
      // Local flag already prevents repeat popups
    }
  }

  async function handleDismiss() {
    setVisible(false);
    if (dontShowAgain) {
      await persistCompletion();
    }
  }

  async function handleNext() {
    const isLast = stepIndex >= TOUR_STEPS.length - 1;
    if (isLast) {
      setVisible(false);
      await persistCompletion();
      return;
    }
    setStepIndex((cur) => cur + 1);
  }

  if (!visible) return null;

  const current = TOUR_STEPS[stepIndex];
  const Icon = current.icon;
  const isLast = stepIndex >= TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-label="শুরু করার নির্দেশিকা"
      className="fixed inset-x-4 bottom-4 z-40 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-96"
    >
      <div className="card-soft border-primary/40 bg-card p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Icon className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-[11px] font-medium text-primary">
                ধাপ {bn(stepIndex + 1)} / {bn(TOUR_STEPS.length)}
              </p>
              <p className="text-sm font-semibold text-foreground">{current.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="ট্যুর বন্ধ করুন"
            className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-foreground">
          {current.message}
        </p>

        <div className="mt-2">
          <Link
            to={current.to}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            এখনই দেখুন
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {/* Progress dots */}
        <div className="mt-4 flex items-center gap-1.5">
          {TOUR_STEPS.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIndex ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/30"
              }`}
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>আর দেখাবেন না</span>
          </label>

          <Button
            type="button"
            size="sm"
            onClick={handleNext}
            className="h-9 gap-1.5 rounded-xl px-4"
          >
            {isLast ? "শেষ" : "পরবর্তী"}
            {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
