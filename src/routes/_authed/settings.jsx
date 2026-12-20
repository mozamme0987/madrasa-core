import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  CreditCard,
  Database,
  Download,
  KeyRound,
  Loader2,
  Save,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import RequireAdmin from "@/components/RequireAdmin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { friendlyError } from "@/lib/errors";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { bn } from "@/lib/bn";
import {
  exportOrganizationData,
  getAiSettings,
  getSettingsData,
  removeMember,
  saveAiSettings,
  saveMemberRole,
  seedDemoData,
  testAiConnection,
  updateOrganization,
} from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/settings")({
  component: SettingsRoute,
});

const selectClass =
  "h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

const TRIAL_DAYS = 30;

function SettingsRoute() {
  return (
    <RequireAdmin>
      <SettingsPage />
    </RequireAdmin>
  );
}

function downloadFile(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function toCsv(headers, rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const headerLine = headers.map(esc).join(",");
  const bodyLines = rows.map((row) => row.map(esc).join(","));
  return "\uFEFF" + [headerLine, ...bodyLines].join("\n");
}

function SettingsPage() {
  const router = useRouter();
  const loadSettings = useServerFn(getSettingsData);
  const saveOrg = useServerFn(updateOrganization);
  const upsertMember = useServerFn(saveMemberRole);
  const deleteMember = useServerFn(removeMember);
  const exportData = useServerFn(exportOrganizationData);
  const runSeedDemo = useServerFn(seedDemoData);
  const fetchAiSettings = useServerFn(getAiSettings);
  const updateAiSettings = useServerFn(saveAiSettings);
  const checkAiConnection = useServerFn(testAiConnection);

  const [loading, setLoading] = useState(true);
  const [savingOrg, setSavingOrg] = useState(false);
  const [savingMember, setSavingMember] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [organization, setOrganization] = useState(null);
  const [orgForm, setOrgForm] = useState({ name: "", address: "", phone: "" });
  const [members, setMembers] = useState([]);
  const [currentEmail, setCurrentEmail] = useState("");
  const [memberForm, setMemberForm] = useState({ user_email: "", role: "teacher" });
  const [memberError, setMemberError] = useState("");
  const [orgError, setOrgError] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [deletingMember, setDeletingMember] = useState(null);
  const [removingMember, setRemovingMember] = useState(false);
  const [seedModalOpen, setSeedModalOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [renameToDemo, setRenameToDemo] = useState(false);
  const [aiProvider, setAiProvider] = useState("openai");
  const [aiApiKeyInput, setAiApiKeyInput] = useState("");
  const [aiSecretStatus, setAiSecretStatus] = useState({
    hasOpenaiKey: false,
    hasAnthropicKey: false,
  });
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadSettings();
      setOrganization(data.organization || null);
      setOrgForm({
        name: data.organization?.name || "",
        address: data.organization?.address || "",
        phone: data.organization?.phone || "",
      });
      setMembers(data.members || []);
      setCurrentEmail((data.currentUserEmail || "").toLowerCase());
      try {
        const ai = await fetchAiSettings();
        setAiProvider(ai?.provider === "anthropic" ? "anthropic" : "openai");
        setAiSecretStatus({
          hasOpenaiKey: Boolean(ai?.hasOpenaiKey),
          hasAnthropicKey: Boolean(ai?.hasAnthropicKey),
        });
      } catch {
        // Non-fatal
      }
    } catch (err) {
      toast.error(friendlyError(err, "সেটিংস লোড করা যায়নি।"));
    } finally {
      setLoading(false);
    }
  }, [loadSettings, fetchAiSettings]);

  useEffect(() => {
    load();
  }, [load]);

  const trialDaysLeft = useMemo(() => {
    const createdRaw = organization?.created_at || organization?.created_date;
    if (!createdRaw) return TRIAL_DAYS;
    const createdAt = new Date(createdRaw).getTime();
    if (Number.isNaN(createdAt)) return TRIAL_DAYS;
    const elapsedDays = Math.floor((Date.now() - createdAt) / (1000 * 60 * 60 * 24));
    return Math.max(0, TRIAL_DAYS - elapsedDays);
  }, [organization]);

  async function handleSaveOrg(event) {
    event.preventDefault();
    if (orgForm.name.trim().length < 2) {
      setOrgError("প্রতিষ্ঠানের নাম কমপক্ষে ২ অক্ষরের হতে হবে।");
      return;
    }
    setOrgError("");
    setSavingOrg(true);
    try {
      const res = await saveOrg({
        data: {
          name: orgForm.name.trim(),
          address: orgForm.address.trim(),
          phone: orgForm.phone.trim(),
        },
      });
      if (res?.organization) setOrganization(res.organization);
      await router.invalidate();
      toast.success("মাদ্রাসার তথ্য সংরক্ষিত হয়েছে");
    } catch (err) {
      toast.error(friendlyError(err, "তথ্য সংরক্ষণ করা যায়নি।"));
    } finally {
      setSavingOrg(false);
    }
  }

  async function handleInviteMember(event) {
    event.preventDefault();
    const email = memberForm.user_email.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMemberError("সঠিক ইমেইল ঠিকানা লিখুন।");
      return;
    }
    setMemberError("");
    setSavingMember(true);
    try {
      await upsertMember({
        data: {
          user_email: email,
          role: memberForm.role,
        },
      });
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const link = `${origin}/register?email=${encodeURIComponent(email)}`;
      setInviteLink(link);
      setCopiedInvite(false);
      setMemberForm({ user_email: "", role: "teacher" });
      toast.success("ব্যবহারকারী যুক্ত হয়েছে", {
        description: "আমন্ত্রণ লিংকটি কপি করে ইমেইল/হোয়াটসঅ্যাপে পাঠাতে পারেন।",
      });
      await load();
    } catch (err) {
      toast.error(friendlyError(err, "ব্যবহারকারী যুক্ত করা যায়নি।"));
    } finally {
      setSavingMember(false);
    }
  }

  async function copyInviteLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedInvite(true);
      toast.success("আমন্ত্রণ লিংক কপি হয়েছে");
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast.error("লিংক কপি করা যায়নি। ম্যানুয়ালি সিলেক্ট করে কপি করুন।");
    }
  }

  async function handleRoleChange(member, nextRole) {
    try {
      await upsertMember({ data: { user_email: member.user_email, role: nextRole } });
      toast.success("রোল আপডেট হয়েছে");
      await load();
    } catch (err) {
      toast.error(friendlyError(err, "রোল পরিবর্তন করা যায়নি।"));
    }
  }

  async function confirmRemoveMember() {
    if (!deletingMember) return;
    setRemovingMember(true);
    try {
      await deleteMember({ data: { id: deletingMember.id } });
      toast.success("সদস্য বাদ দেওয়া হয়েছে");
      setDeletingMember(null);
      await load();
    } catch (err) {
      toast.error(friendlyError(err, "সদস্য বাদ দেওয়া যায়নি।"));
    } finally {
      setRemovingMember(false);
    }
  }

  function buildEntityCsv(payload, entity) {
    const stamp = new Date().toISOString().slice(0, 10);
    const studentNames = new Map((payload.students || []).map((s) => [s.id, s.name]));
    const categoryNames = new Map((payload.feeCategories || []).map((c) => [c.id, c.name]));

    if (entity === "students") {
      return {
        fileName: `madrasacore_students_${stamp}.csv`,
        csv: toCsv(
          ["id", "organization_id", "name", "class_name", "parent_phone", "residential_status", "created_at"],
          (payload.students || []).map((s) => [
            s.id,
            s.organization_id || "",
            s.name,
            s.class_name,
            s.parent_phone || "",
            s.residential_status ? "true" : "false",
            s.created_at || s.created_date || "",
          ])
        ),
      };
    }

    if (entity === "feeRecords") {
      return {
        fileName: `madrasacore_fee_records_${stamp}.csv`,
        csv: toCsv(
          [
            "id",
            "organization_id",
            "student_id",
            "student_name",
            "category_id",
            "category_name",
            "amount",
            "status",
            "month",
            "recorded_at",
          ],
          (payload.feeRecords || []).map((f) => [
            f.id,
            f.organization_id || "",
            f.student_id,
            studentNames.get(f.student_id) || "",
            f.category_id,
            categoryNames.get(f.category_id) || "",
            f.amount,
            f.status,
            f.month,
            f.recorded_at || f.created_date || "",
          ])
        ),
      };
    }

    return {
      fileName: `madrasacore_hifz_records_${stamp}.csv`,
      csv: toCsv(
        [
          "id",
          "organization_id",
          "student_id",
          "student_name",
          "para_number",
          "surah_name",
          "status",
          "recorded_at",
        ],
        (payload.hifzRecords || []).map((h) => [
          h.id,
          h.organization_id || "",
          h.student_id,
          studentNames.get(h.student_id) || "",
          h.para_number,
          h.surah_name || "",
          h.status,
          h.recorded_at || h.created_date || "",
        ])
      ),
    };
  }

  async function handleExportSingleCsv(entity, label) {
    setExportingCsv(true);
    try {
      const payload = await exportData();
      const { fileName, csv } = buildEntityCsv(payload, entity);
      downloadFile(csv, fileName, "text/csv;charset=utf-8;");
      toast.success(`${label} CSV ডাউনলোড হয়েছে`, { description: fileName });
    } catch (err) {
      toast.error(err?.message || "CSV ডাউনলোড করা যায়নি।");
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleExportAllCsv() {
    setExportingCsv(true);
    try {
      const payload = await exportData();
      const students = buildEntityCsv(payload, "students");
      const fees = buildEntityCsv(payload, "feeRecords");
      const hifz = buildEntityCsv(payload, "hifzRecords");

      downloadFile(students.csv, students.fileName, "text/csv;charset=utf-8;");
      setTimeout(() => {
        downloadFile(fees.csv, fees.fileName, "text/csv;charset=utf-8;");
      }, 250);
      setTimeout(() => {
        downloadFile(hifz.csv, hifz.fileName, "text/csv;charset=utf-8;");
      }, 500);

      toast.success("৩টি CSV ফাইল ডাউনলোড শুরু হয়েছে", {
        description: "Students, FeeRecords এবং HifzRecords",
      });
    } catch (err) {
      toast.error(err?.message || "CSV ডাউনলোড করা যায়নি।");
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleJsonBackup() {
    setExportingJson(true);
    try {
      const payload = await exportData();
      const stamp = new Date().toISOString().slice(0, 10);
      const backup = {
        organization: payload.organization || null,
        students: payload.students || [],
        feeCategories: payload.feeCategories || [],
        feeRecords: payload.feeRecords || [],
        hifzRecords: payload.hifzRecords || [],
      };
      const fileName = `madrasacore_backup_${stamp}.json`;
      downloadFile(JSON.stringify(backup, null, 2), fileName, "application/json;charset=utf-8;");
      toast.success("JSON ব্যাকআপ ফাইল ডাউনলোড হয়েছে", { description: fileName });
    } catch (err) {
      toast.error(err?.message || "ব্যাকআপ তৈরি করা যায়নি।");
    } finally {
      setExportingJson(false);
    }
  }

  async function handleConfirmSeedDemo() {
    setSeeding(true);
    try {
      const res = await runSeedDemo({ data: { renameToDemo } });
      toast.success("ডেমো ডেটা সফলভাবে লোড হয়েছে!", {
        description: `${bn(res.studentsCount)} জন শিক্ষার্থী, ${bn(res.feeRecordsCount)}টি ফি ও ${bn(res.hifzRecordsCount)}টি হিফজ রেকর্ড যুক্ত হয়েছে।`,
      });
      setSeedModalOpen(false);
      await router.invalidate();
      await load();
    } catch (err) {
      toast.error(friendlyError(err, "ডেমো ডেটা লোড করা যায়নি।"));
    } finally {
      setSeeding(false);
    }
  }

  async function handleSaveAiSettings(event) {
    event.preventDefault();
    setSavingAi(true);
    setAiTestResult(null);
    try {
      const res = await updateAiSettings({ data: { provider: aiProvider } });
      setAiSecretStatus({
        hasOpenaiKey: Boolean(res?.hasOpenaiKey),
        hasAnthropicKey: Boolean(res?.hasAnthropicKey),
      });
      setAiApiKeyInput("");
      toast.success("AI প্রোভাইডার সংরক্ষিত হয়েছে", {
        description:
          "নিরাপত্তার জন্য API Key Base44 Secrets-এ (OPENAI_API_KEY / ANTHROPIC_API_KEY) সংরক্ষণ করুন।",
      });
    } catch (err) {
      toast.error(friendlyError(err, "AI সেটিংস সংরক্ষণ করা যায়নি।"));
    } finally {
      setSavingAi(false);
    }
  }

  async function handleTestAiConnection() {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await checkAiConnection({
        data: {
          provider: aiProvider,
          apiKey: aiApiKeyInput.trim() || undefined,
        },
      });
      setAiTestResult(res);
      if (res?.ok) {
        toast.success(res.message || "AI সংযোগ সফল!");
      } else {
        toast.error(res?.message || "সংযোগ পরীক্ষা ব্যর্থ হয়েছে।");
      }
    } catch (err) {
      const msg = friendlyError(err, "সংযোগ পরীক্ষা করা যায়নি।");
      setAiTestResult({ ok: false, message: msg });
      toast.error(msg);
    } finally {
      setTestingAi(false);
    }
  }

  function handleUpgradePlaceholder() {
    toast.info("শীঘ্রই আসছে", {
      description: "অনলাইন পেমেন্ট ও প্ল্যান আপগ্রেড সুবিধা পরবর্তী আপডেটে যুক্ত হবে।",
    });
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="লোড হচ্ছে" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="সেটিংস"
        subtitle="মাদ্রাসার তথ্য, ব্যবহারকারী, ডেটা ব্যাকআপ এবং সাবস্ক্রিপশন পরিচালনা করুন।"
      />

      <Tabs defaultValue="organization" className="space-y-5">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 rounded-2xl bg-muted/60 p-1.5 sm:grid-cols-3 lg:grid-cols-5">
          <TabsTrigger value="organization" className="gap-1.5 rounded-xl py-2.5 text-xs sm:text-sm">
            <Building2 className="h-4 w-4 shrink-0" />
            <span className="truncate">মাদ্রাসার তথ্য</span>
          </TabsTrigger>
          <TabsTrigger value="users" className="gap-1.5 rounded-xl py-2.5 text-xs sm:text-sm">
            <Users className="h-4 w-4 shrink-0" />
            <span className="truncate">ব্যবহারকারী</span>
          </TabsTrigger>
          <TabsTrigger value="data" className="gap-1.5 rounded-xl py-2.5 text-xs sm:text-sm">
            <Database className="h-4 w-4 shrink-0" />
            <span className="truncate">ডেটা</span>
          </TabsTrigger>
          <TabsTrigger value="api" className="gap-1.5 rounded-xl py-2.5 text-xs sm:text-sm">
            <KeyRound className="h-4 w-4 shrink-0" />
            <span className="truncate">API সংযোগ</span>
          </TabsTrigger>
          <TabsTrigger value="subscription" className="gap-1.5 rounded-xl py-2.5 text-xs sm:text-sm">
            <CreditCard className="h-4 w-4 shrink-0" />
            <span className="truncate">সাবস্ক্রিপশন</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: মাদ্রাসার তথ্য */}
        <TabsContent value="organization">
          <form onSubmit={handleSaveOrg} className="card-soft space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-xl text-foreground">মাদ্রাসার তথ্য</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                আপনার প্রতিষ্ঠানের নাম, ঠিকানা ও যোগাযোগের নম্বর পরিবর্তন করুন।
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="set-org-name">প্রতিষ্ঠানের নাম *</Label>
                <Input
                  id="set-org-name"
                  value={orgForm.name}
                  onChange={(e) => {
                    setOrgForm((c) => ({ ...c, name: e.target.value }));
                    if (orgError) setOrgError("");
                  }}
                  placeholder="যেমন: দারুল উলুম হিফজ মাদরাসা"
                  className="h-11"
                  aria-invalid={Boolean(orgError)}
                  required
                />
                {orgError && (
                  <p role="alert" className="text-xs text-destructive">
                    {orgError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-org-address">ঠিকানা</Label>
                <Input
                  id="set-org-address"
                  value={orgForm.address}
                  onChange={(e) => setOrgForm((c) => ({ ...c, address: e.target.value }))}
                  placeholder="গ্রাম / এলাকা, থানা, জেলা"
                  className="h-11"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-org-phone">ফোন নম্বর</Label>
                <Input
                  id="set-org-phone"
                  value={orgForm.phone}
                  onChange={(e) => setOrgForm((c) => ({ ...c, phone: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  inputMode="tel"
                  className="h-11"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link
                to="/fees/categories"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <Tag className="h-3.5 w-3.5" />
                ফি বিভাগ ব্যবস্থাপনা পেজে যান
              </Link>

              <Button type="submit" disabled={savingOrg} className="h-11 gap-2 rounded-2xl px-6">
                {savingOrg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                সংরক্ষণ করুন
              </Button>
            </div>
          </form>
        </TabsContent>

        {/* Tab 2: ব্যবহারকারী */}
        <TabsContent value="users">
          <div className="card-soft space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-xl text-foreground">ব্যবহারকারী ও অনুমতি</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                অ্যাডমিন সব ফিচার পরিচালনা করতে পারবেন। শিক্ষক শুধু শিক্ষার্থী দেখতে এবং হিফজ রেকর্ড যোগ/সম্পাদনা করতে পারবেন।
              </p>
            </div>

            <form
              onSubmit={handleInviteMember}
              className="space-y-3 rounded-2xl border border-border/70 bg-muted/25 p-4"
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <UserPlus className="h-4 w-4 text-primary" />
                নতুন ব্যবহারকারী আমন্ত্রণ করুন
              </p>

              <div className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
                <div className="space-y-1">
                  <Label htmlFor="member-email" className="text-xs">
                    ইমেইল ঠিকানা
                  </Label>
                  <Input
                    id="member-email"
                    type="email"
                    placeholder="teacher@example.com"
                    value={memberForm.user_email}
                    onChange={(e) => {
                      setMemberForm((c) => ({ ...c, user_email: e.target.value }));
                      if (memberError) setMemberError("");
                    }}
                    className="h-10 bg-card"
                    aria-invalid={Boolean(memberError)}
                    required
                  />
                  {memberError && (
                    <p role="alert" className="text-xs text-destructive">
                      {memberError}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="member-role" className="text-xs">
                    রোল
                  </Label>
                  <select
                    id="member-role"
                    value={memberForm.role}
                    onChange={(e) => setMemberForm((c) => ({ ...c, role: e.target.value }))}
                    className={`${selectClass} w-full`}
                  >
                    <option value="teacher">শিক্ষক</option>
                    <option value="admin">অ্যাডমিন</option>
                  </select>
                </div>

                <Button type="submit" disabled={savingMember} className="h-10 gap-1.5 rounded-xl">
                  {savingMember ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  নতুন ব্যবহারকারী আমন্ত্রণ করুন
                </Button>
              </div>

              {inviteLink && (
                <div className="space-y-1.5 rounded-xl border border-primary/30 bg-primary/5 p-3">
                  <p className="text-[11px] font-medium text-primary">
                    আমন্ত্রণ লিংক তৈরি হয়েছে (স্বয়ংক্রিয় ইমেইল পাঠানো এখনো চালু নয় — নিচের লিংকটি শেয়ার করুন):
                  </p>
                  <div className="flex items-center gap-2">
                    <Input value={inviteLink} readOnly className="h-9 bg-card text-xs" />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={copyInviteLink}
                      className="h-9 shrink-0 gap-1 rounded-xl"
                    >
                      {copiedInvite ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          কপি হয়েছে
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          কপি
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </form>

            {/* Members List */}
            <div className="divide-y divide-border/60">
              {members.map((member) => {
                const isSelf = member.user_email?.toLowerCase() === currentEmail;
                return (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-foreground">{member.user_email}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {isSelf
                          ? "আপনার অ্যাকাউন্ট"
                          : member.role === "admin"
                            ? "অ্যাডমিন — পূর্ণ অ্যাক্সেস"
                            : "শিক্ষক — শিক্ষার্থী (পড়া) ও হিফজ"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={member.role}
                        disabled={isSelf}
                        onChange={(e) => handleRoleChange(member, e.target.value)}
                        aria-label="রোল নির্বাচন"
                        className={`${selectClass} h-9 text-xs disabled:opacity-60`}
                      >
                        <option value="admin">অ্যাডমিন</option>
                        <option value="teacher">শিক্ষক</option>
                      </select>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setDeletingMember(member)}
                          aria-label="সদস্য মুছে ফেলুন"
                          className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </TabsContent>

        {/* Tab 3: ডেটা */}
        <TabsContent value="data">
          <div className="card-soft space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-xl text-foreground">ডেটা এক্সপোর্ট ও ব্যাকআপ</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                আপনার মাদ্রাসার সকল তথ্য CSV অথবা JSON ব্যাকআপ হিসেবে ডাউনলোড করে সংরক্ষণ করুন।
              </p>
            </div>

            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-300/70 bg-amber-50/80 px-4 py-3 text-sm text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="font-medium">ব্যাকআপ নিয়মিত নিন</span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-muted/20 p-5">
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">CSV এক্সপোর্ট (UTF-8)</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      প্রতিটি টেবিল আলাদা CSV ফাইলে বাংলা ফন্ট সাপোর্টসহ ডাউনলোড করুন।
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={exportingCsv}
                      onClick={() => handleExportSingleCsv("students", "শিক্ষার্থী")}
                      className="h-9 justify-start gap-2 rounded-xl"
                    >
                      <Download className="h-3.5 w-3.5 text-primary" />
                      Students CSV ডাউনলোড
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={exportingCsv}
                      onClick={() => handleExportSingleCsv("feeRecords", "ফি রেকর্ড")}
                      className="h-9 justify-start gap-2 rounded-xl"
                    >
                      <Download className="h-3.5 w-3.5 text-primary" />
                      FeeRecords CSV ডাউনলোড
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={exportingCsv}
                      onClick={() => handleExportSingleCsv("hifzRecords", "হিফজ রেকর্ড")}
                      className="h-9 justify-start gap-2 rounded-xl"
                    >
                      <Download className="h-3.5 w-3.5 text-primary" />
                      HifzRecords CSV ডাউনলোড
                    </Button>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={exportingCsv}
                  onClick={handleExportAllCsv}
                  className="h-11 gap-2 rounded-xl"
                >
                  {exportingCsv ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 text-primary" />
                  )}
                  সব ডেটা CSV ডাউনলোড করুন
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-muted/20 p-5">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">সম্পূর্ণ JSON ব্যাকআপ</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    প্রতিষ্ঠানের তথ্য, সদস্য, ফি বিভাগ, শিক্ষার্থী, ফি, হিফজ ও রিপোর্টের একটি পূর্ণ ব্যাকআপ ফাইল তৈরি করবে।
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={exportingJson}
                  onClick={handleJsonBackup}
                  className="h-11 w-full gap-2 rounded-xl sm:w-auto"
                >
                  {exportingJson ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Database className="h-4 w-4" />
                  )}
                  ডেটা ব্যাকআপ
                </Button>
              </div>
            </div>

            {/* Admin-only Demo Data Seed Card */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-primary/25 bg-primary/5 p-5 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Sparkles className="h-4 w-4 text-primary" />
                  টেস্টিংয়ের জন্য ডেমো ডেটা
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  ৪টি ফি বিভাগ, ২০ জন শিক্ষার্থী, গত ২ মাসের ফি রেকর্ড এবং ১০ জন শিক্ষার্থীর হিফজ রেকর্ড এক ক্লিকে যুক্ত করুন।
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={seeding}
                onClick={() => setSeedModalOpen(true)}
                className="h-11 w-full shrink-0 gap-2 rounded-xl border-primary/30 bg-card text-primary hover:bg-primary/10 sm:w-auto"
              >
                <Sparkles className="h-4 w-4" />
                ডেমো ডেটা লোড করুন
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* Tab: API সংযোগ */}
        <TabsContent value="api">
          <form onSubmit={handleSaveAiSettings} className="card-soft space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-xl text-foreground">API সংযোগ (AI আরবি নাম প্রস্তাব)</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                শিক্ষার্থী ও অভিভাবকের বাংলা ও ইংরেজি নাম থেকে AI আরবি নামের প্রস্তাব দিতে প্রোভাইডার নির্বাচন করুন। API Key কখনোই ফ্রন্টএন্ড কোডে দেখানো হয় না।
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-muted/25 px-4 py-3 text-xs">
                <span className="font-medium text-foreground">OpenAI (OPENAI_API_KEY)</span>
                <span
                  className={
                    aiSecretStatus.hasOpenaiKey
                      ? "rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700"
                      : "rounded-full bg-muted px-2.5 py-0.5 font-medium text-muted-foreground"
                  }
                >
                  {aiSecretStatus.hasOpenaiKey ? "কনফিগার করা আছে" : "কনফিগার করা হয়নি"}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-muted/25 px-4 py-3 text-xs">
                <span className="font-medium text-foreground">Anthropic (ANTHROPIC_API_KEY)</span>
                <span
                  className={
                    aiSecretStatus.hasAnthropicKey
                      ? "rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700"
                      : "rounded-full bg-muted px-2.5 py-0.5 font-medium text-muted-foreground"
                  }
                >
                  {aiSecretStatus.hasAnthropicKey ? "কনফিগার করা আছে" : "কনফিগার করা হয়নি"}
                </span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider">AI Provider নির্বাচন</Label>
                <select
                  id="ai-provider"
                  value={aiProvider}
                  onChange={(e) => {
                    setAiProvider(e.target.value);
                    setAiTestResult(null);
                  }}
                  className={`${selectClass} h-11 w-full`}
                >
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ai-api-key">AI API Key (শুধু সংযোগ পরীক্ষার জন্য)</Label>
                <Input
                  id="ai-api-key"
                  type="password"
                  autoComplete="off"
                  value={aiApiKeyInput}
                  onChange={(e) => setAiApiKeyInput(e.target.value)}
                  placeholder="sk-... (খালি রাখলে Base44 Secret ব্যবহার হবে)"
                  className="h-11"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-amber-300/70 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
              <strong>নিরাপত্তা নোট:</strong> API Key কখনোই ব্রাউজার বা ডাটাবেসে প্লেইনটেক্সটে সংরক্ষণ করা হয় না। স্থায়ীভাবে ব্যবহারের জন্য Base44 ড্যাশবোর্ডের <strong>Settings → Secrets</strong> (অথবা CLI: <code className="rounded bg-white/70 px-1">npx base44 secrets set OPENAI_API_KEY=...</code>) এ <code className="rounded bg-white/70 px-1">OPENAI_API_KEY</code> অথবা <code className="rounded bg-white/70 px-1">ANTHROPIC_API_KEY</code> সেট করুন।
            </div>

            {aiTestResult && (
              <p
                role="status"
                className={
                  aiTestResult.ok
                    ? "rounded-xl bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700"
                    : "rounded-xl bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive"
                }
              >
                {aiTestResult.message}
              </p>
            )}

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
              <Button
                type="submit"
                disabled={savingAi || testingAi}
                className="h-11 w-full gap-2 rounded-2xl px-6 sm:w-auto"
              >
                {savingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                প্রোভাইডার সংরক্ষণ করুন
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={testingAi || savingAi}
                onClick={handleTestAiConnection}
                className="h-11 w-full gap-2 rounded-2xl px-6 sm:w-auto"
              >
                {testingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4 text-primary" />}
                সংযোগ পরীক্ষা করুন
              </Button>
            </div>
          </form>
        </TabsContent>

        {/* Tab 4: সাবস্ক্রিপশন */}
        <TabsContent value="subscription">
          <div className="card-soft space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl text-foreground">সাবস্ক্রিপশন</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  আপনার বর্তমান প্ল্যান ও মেয়াদের তথ্য।
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary">
                ট্রায়াল — {bn(trialDaysLeft)} দিন বাকি
              </span>
            </div>

            <div className="rounded-2xl border border-border/70 bg-muted/20 p-5">
              <p className="text-xs text-muted-foreground">বর্তমান প্ল্যান</p>
              <p className="mt-1 font-display text-2xl text-foreground">
                ট্রায়াল — {bn(trialDaysLeft)} দিন বাকি
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                ট্রায়াল চলাকালীন শিক্ষার্থী ব্যবস্থাপনা, ফি সংগ্রহ, হিফজ ট্র্যাকিং এবং PDF রিপোর্টসহ সব সুবিধা ব্যবহার করতে পারবেন।
              </p>
            </div>

            <Button
              type="button"
              onClick={handleUpgradePlaceholder}
              className="h-11 gap-2 rounded-2xl px-6"
            >
              <CreditCard className="h-4 w-4" />
              প্ল্যান আপগ্রেড করুন
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* Confirm Seed Demo Data Dialog */}
      <Dialog
        open={seedModalOpen}
        onOpenChange={(open) => {
          if (!open && !seeding) setSeedModalOpen(false);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">ডেমো ডেটা লোড করবেন?</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              আপনার প্রতিষ্ঠানে ২০ জন নমুনা শিক্ষার্থী, ৪টি ফি বিভাগ (আবাসিক ৳১৫০০, খাবার ৳৮০০, দান ৳০, বৃত্তি ৳০), গত ২ মাসের ফি রেকর্ড ও ১০ জন শিক্ষার্থীর হিফজ রেকর্ড যুক্ত হবে।
            </DialogDescription>
          </DialogHeader>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-xs text-foreground">
            <input
              type="checkbox"
              checked={renameToDemo}
              onChange={(e) => setRenameToDemo(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>প্রতিষ্ঠানের নাম &quot;ডেমো মাদ্রাসা&quot; হিসেবে পরিবর্তন করুন</span>
          </label>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={seeding}
              onClick={() => setSeedModalOpen(false)}
              className="w-full rounded-xl sm:w-auto"
            >
              বাতিল
            </Button>
            <Button
              type="button"
              disabled={seeding}
              onClick={handleConfirmSeedDemo}
              className="w-full gap-2 rounded-xl sm:w-auto"
            >
              {seeding && <Loader2 className="h-4 w-4 animate-spin" />}
              ডেমো ডেটা লোড করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Remove Member Dialog */}
      <Dialog
        open={Boolean(deletingMember)}
        onOpenChange={(open) => {
          if (!open && !removingMember) setDeletingMember(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">সদস্য বাদ দেবেন?</DialogTitle>
            <DialogDescription className="text-sm">
              <strong className="text-foreground">{deletingMember?.user_email}</strong> এর এই প্রতিষ্ঠানে প্রবেশাধিকার বন্ধ হয়ে যাবে।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={removingMember}
              onClick={() => setDeletingMember(null)}
              className="rounded-xl"
            >
              বাতিল
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={removingMember}
              onClick={confirmRemoveMember}
              className="rounded-xl"
            >
              {removingMember && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              বাদ দিন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
