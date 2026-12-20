import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FORBIDDEN_TEXT } from "@/components/RequireAdmin";
import { useOrg } from "@/lib/OrgContext";
import {
  StepFeeCategories,
  StepOrgInfo,
  StepStudents,
} from "@/components/onboarding/OnboardingSteps";
import { bn } from "@/lib/bn";
import {
  addOnboardingStudents,
  createOrganization,
  getOnboardingData,
  saveFeeCategories,
  updateOrganization,
} from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/onboarding")({
  component: OnboardingPage,
});

const DEFAULT_CATEGORIES = ["আবাসিক", "খাবার", "দান", "বৃত্তি"];

const WIZARD_STEPS = [
  { id: 1, title: "আপনার মাদ্রাসার তথ্য" },
  { id: 2, title: "ফি বিভাগ তৈরি করুন" },
  { id: 3, title: "শিক্ষার্থী যোগ করুন" },
];

const toCategoryRows = (categories) => {
  if (Array.isArray(categories) && categories.length > 0) {
    return categories.map((cat) => ({
      _key: cat.id,
      id: cat.id,
      name: cat.name ?? "",
      default_amount: cat.default_amount ?? 0,
    }));
  }
  return DEFAULT_CATEGORIES.map((name, idx) => ({
    _key: `default-${idx}`,
    name,
    default_amount: 0,
  }));
};

function OnboardingPage() {
  const orgCtx = useOrg();
  const router = useRouter();
  const navigate = useNavigate();

  const loadData = useServerFn(getOnboardingData);
  const createOrg = useServerFn(createOrganization);
  const updateOrg = useServerFn(updateOrganization);
  const saveCategories = useServerFn(saveFeeCategories);
  const addStudents = useServerFn(addOnboardingStudents);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [organization, setOrganization] = useState(null);
  const [orgForm, setOrgForm] = useState({ name: "", address: "", phone: "" });
  const [categories, setCategories] = useState(() => toCategoryRows([]));
  const [savedStudents, setSavedStudents] = useState([]);
  const [csvPreview, setCsvPreview] = useState([]);

  useEffect(() => {
    if (orgCtx?.organization && orgCtx?.role !== "admin") {
      toast.error(FORBIDDEN_TEXT);
      navigate({ to: "/", replace: true });
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        const data = await loadData();
        if (!active) return;
        const pendingName = sessionStorage.getItem("pending_org_name") || "";
        if (data?.organization) {
          setOrganization(data.organization);
          setOrgForm({
            name: data.organization.name || pendingName,
            address: data.organization.address || "",
            phone: data.organization.phone || "",
          });
          setCategories(toCategoryRows(data.categories));
          setSavedStudents(data.students || []);
          sessionStorage.removeItem("pending_org_name");
        } else {
          setOrgForm((cur) => ({ ...cur, name: cur.name || pendingName }));
        }
      } catch (err) {
        if (!active) return;
        if (err?.status === 403 || err?.message === FORBIDDEN_TEXT) {
          toast.error(FORBIDDEN_TEXT);
          navigate({ to: "/", replace: true });
          return;
        }
        setError(err?.message || "তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadData, navigate, orgCtx?.organization, orgCtx?.role]);

  async function handleStep1Submit(e) {
    e.preventDefault();
    setError("");
    if (orgForm.name.trim().length < 2) {
      setError("প্রতিষ্ঠানের নাম কমপক্ষে ২ অক্ষরের হতে হবে।");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: orgForm.name.trim(),
        address: orgForm.address.trim(),
        phone: orgForm.phone.trim(),
      };
      if (organization) {
        const res = await updateOrg({ data: payload });
        setOrganization(res.organization);
      } else {
        const res = await createOrg({ data: payload });
        setOrganization(res.organization);
        sessionStorage.removeItem("pending_org_name");
        const refreshed = await loadData();
        setCategories(toCategoryRows(refreshed.categories));
        setSavedStudents(refreshed.students || []);
      }
      await router.invalidate();
      toast.success("প্রতিষ্ঠানের তথ্য সংরক্ষিত হয়েছে");
      setStep(2);
    } catch (err) {
      setError(err?.message || "তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  }

  async function handleStep2Submit(e) {
    e.preventDefault();
    setError("");
    const cleaned = categories.map((item) => ({
      id: item.id,
      name: String(item.name ?? "").trim(),
      default_amount: Number(item.default_amount === "" ? 0 : item.default_amount),
    }));
    if (cleaned.length === 0 || cleaned.some((item) => !item.name)) {
      setError("প্রতিটি ফি বিভাগের নাম লিখুন।");
      return;
    }
    if (cleaned.some((item) => !Number.isFinite(item.default_amount) || item.default_amount < 0)) {
      setError("ডিফল্ট পরিমাণ সঠিক অঙ্কে লিখুন (০ বা তার বেশি)।");
      return;
    }

    setBusy(true);
    try {
      const res = await saveCategories({ data: { categories: cleaned } });
      setCategories(toCategoryRows(res.categories));
      toast.success("ফি বিভাগসমূহ সংরক্ষিত হয়েছে");
      setStep(3);
    } catch (err) {
      setError(err?.message || "ফি বিভাগ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddManual(student) {
    setError("");
    setBusy(true);
    try {
      const res = await addStudents({ data: { students: [student] } });
      const created = Array.isArray(res.created) ? res.created : [];
      if (created.length > 0) {
        setSavedStudents((cur) => [...created, ...cur]);
      } else {
        const refreshed = await loadData();
        setSavedStudents(refreshed.students || []);
      }
      toast.success("শিক্ষার্থী যোগ করা হয়েছে");
      return true;
    } catch (err) {
      setError(err?.message || "শিক্ষার্থী যোগ করা যায়নি। আবার চেষ্টা করুন।");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCsv() {
    if (csvPreview.length === 0) return false;
    setError("");
    setBusy(true);
    try {
      const res = await addStudents({ data: { students: csvPreview } });
      const count = res.count ?? csvPreview.length;
      setCsvPreview([]);
      const refreshed = await loadData();
      setSavedStudents(refreshed.students || []);
      toast.success(`${bn(count)} জন শিক্ষার্থী সফলভাবে যোগ হয়েছে`);
      return true;
    } catch (err) {
      setError(err?.message || "CSV থেকে শিক্ষার্থী যোগ করা যায়নি। আবার চেষ্টা করুন।");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleFinish() {
    setError("");
    let finalStudentCount = savedStudents.length;
    if (csvPreview.length > 0) {
      setBusy(true);
      try {
        const res = await addStudents({ data: { students: csvPreview } });
        finalStudentCount += res.count ?? csvPreview.length;
        setCsvPreview([]);
      } catch (err) {
        setError(err?.message || "CSV শিক্ষার্থী সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
        setBusy(false);
        return;
      }
    }

    sessionStorage.setItem(
      "onboarding_success",
      JSON.stringify({
        orgName: orgForm.name.trim() || organization?.name || "",
        categoryCount: categories.length,
        studentCount: finalStudentCount,
      })
    );

    setBusy(true);
    await router.invalidate();
    await navigate({ to: "/" });
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      {/* Header */}
      <div className="text-center">
        <h1 className="font-display text-2xl text-foreground sm:text-3xl">
          মাদ্রাসা সেটআপ উইজার্ড
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          মাত্র ৩টি সহজ ধাপে আপনার মাদ্রাসা পরিচালনা শুরু করুন
        </p>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="সেটআপ ধাপসমূহ">
        {WIZARD_STEPS.map((item) => {
          const completed = step > item.id;
          const active = step === item.id;
          return (
            <li
              key={item.id}
              className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-3 text-center transition-colors sm:flex-row sm:gap-2.5 sm:px-3.5 sm:text-left ${
                active
                  ? "border-primary bg-primary/5 text-foreground"
                  : completed
                    ? "border-primary/30 bg-card text-foreground"
                    : "border-border/70 bg-card/60 text-muted-foreground"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  completed
                    ? "bg-primary text-primary-foreground"
                    : active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {completed ? <Check className="h-4 w-4" /> : bn(item.id)}
              </span>
              <span className="text-[11px] font-medium leading-tight sm:text-xs">
                {item.title}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Active Step Card */}
      <div className="card-soft p-5 sm:p-7">
        {step === 1 && (
          <StepOrgInfo
            form={orgForm}
            onChange={(key, value) => setOrgForm((cur) => ({ ...cur, [key]: value }))}
            onSubmit={handleStep1Submit}
            saving={busy}
            error={error}
          />
        )}

        {step === 2 && (
          <StepFeeCategories
            categories={categories}
            onChange={setCategories}
            onBack={() => {
              setError("");
              setStep(1);
            }}
            onSubmit={handleStep2Submit}
            saving={busy}
            error={error}
          />
        )}

        {step === 3 && (
          <StepStudents
            savedStudents={savedStudents}
            csvPreview={csvPreview}
            onCsvPreviewChange={setCsvPreview}
            onAddManual={handleAddManual}
            onImportCsv={handleImportCsv}
            onBack={() => {
              setError("");
              setStep(2);
            }}
            onFinish={handleFinish}
            busy={busy}
            error={error}
          />
        )}
      </div>
    </div>
  );
}
