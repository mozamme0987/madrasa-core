import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import ArabicNameField from "@/components/students/ArabicNameField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { friendlyError } from "@/lib/errors";
import { addOnboardingStudents, suggestArabicName, updateStudent } from "@/lib/server-fns";

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

const DIVISIONS = [
  "ঢাকা",
  "চট্টগ্রাম",
  "রাজশাহী",
  "খুলনা",
  "বরিশাল",
  "সিলেট",
  "রংপুর",
  "ময়মনসিংহ",
];

const JAMAT_GROUPS = [
  {
    label: "প্রাথমিক ও হিফজ",
    options: ["মক্তব বা নূরানী", "নাজেরা", "হিফজুল কুরআন"],
  },
  {
    label: "কিতাব বিভাগ",
    options: [
      "ইবতিদাইয়্যাহ — ১ম থেকে ৫ম শ্রেণি (ইবতিদাইয়্যাহ ও তাইসীর)",
      "মুতাওয়াসসিতাহ — মিজান, নাহবেমীর",
      "সানাবিয়া আম্মাহ — হেদায়াতুন্নাহু, কাফিয়া",
      "সানাবিয়া উলইয়া — শরহে জামি, শরহে বেকায়া",
      "ফজিলত — জালালাইন, মেশকাত",
      "তাকমিল — দাওরায়ে হাদিস",
    ],
  },
  {
    label: "উচ্চতর গবেষণা বিভাগ (তাখাসসুস)",
    options: [
      "ইফতা বিভাগ",
      "উলুমুল হাদিস",
      "তাফসির বিভাগ",
      "আদব বিভাগ",
      "ক্বিরাত ও তাজবিদ",
    ],
  },
];

const initialStatus = (value, status) => {
  if (!String(value ?? "").trim()) return "empty";
  if (["ai_suggested", "verified", "manual"].includes(status)) return status;
  return "manual";
};

const EMPTY_FORM = {
  dakhila_number: "",
  roll_number: "",
  birth_reg_number: "",
  nid_number: "",
  name: "",
  name_en: "",
  name_ar: "",
  name_ar_status: "empty",
  father_name_bn: "",
  father_name_en: "",
  father_name_ar: "",
  father_name_ar_status: "empty",
  mother_name_bn: "",
  mother_name_en: "",
  mother_name_ar: "",
  mother_name_ar_status: "empty",
  village: "",
  post_office: "",
  upazila: "",
  district: "",
  division: "",
  class_name: "",
  monthly_fee: "",
  parent_phone: "",
  residential_status: false,
};

export default function StudentForm({ student = null }) {
  const navigate = useNavigate();
  const addStudents = useServerFn(addOnboardingStudents);
  const editStudent = useServerFn(updateStudent);
  const requestArabic = useServerFn(suggestArabicName);
  const isEditing = Boolean(student?.id);

  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const [suggestingKey, setSuggestingKey] = useState("");
  const [arabicNotes, setArabicNotes] = useState({
    student: "",
    father: "",
    mother: "",
  });

  useEffect(() => {
    if (student) {
      setForm({
        dakhila_number: student.dakhila_number || "",
        roll_number: student.roll_number || "",
        birth_reg_number: student.birth_reg_number || "",
        nid_number: student.nid_number || "",
        name: student.name || "",
        name_en: student.name_en || "",
        name_ar: student.name_ar || "",
        name_ar_status: initialStatus(student.name_ar, student.name_ar_status),
        father_name_bn: student.father_name_bn || "",
        father_name_en: student.father_name_en || "",
        father_name_ar: student.father_name_ar || "",
        father_name_ar_status: initialStatus(student.father_name_ar, student.father_name_ar_status),
        mother_name_bn: student.mother_name_bn || "",
        mother_name_en: student.mother_name_en || "",
        mother_name_ar: student.mother_name_ar || "",
        mother_name_ar_status: initialStatus(student.mother_name_ar, student.mother_name_ar_status),
        village: student.village || "",
        post_office: student.post_office || "",
        upazila: student.upazila || "",
        district: student.district || "",
        division: student.division || "",
        class_name: student.class_name || "",
        monthly_fee:
          student.monthly_fee !== undefined && student.monthly_fee !== null
            ? String(student.monthly_fee)
            : "",
        parent_phone: student.parent_phone || "",
        residential_status: Boolean(student.residential_status),
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErrors({});
    setSubmitError("");
    setArabicNotes({ student: "", father: "", mother: "" });
  }, [student]);

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) {
      setErrors((current) => ({ ...current, [key]: "" }));
    }
  };

  function handleArabicManualChange(valueKey, statusKey, noteKey, value) {
    setForm((current) => ({
      ...current,
      [valueKey]: value,
      [statusKey]: String(value ?? "").trim() ? "manual" : "empty",
    }));
    setArabicNotes((cur) => ({ ...cur, [noteKey]: "" }));
  }

  function handleVerifyArabic(statusKey, noteKey) {
    setForm((current) => ({
      ...current,
      [statusKey]: "verified",
    }));
    setArabicNotes((cur) => ({ ...cur, [noteKey]: "" }));
    toast.success("আরবি নাম যাচাই করা হয়েছে");
  }

  async function handleSuggestArabic({ key, bnName, enName, valueKey, statusKey, roleLabel }) {
    const bnTrim = String(bnName ?? "").trim();
    const enTrim = String(enName ?? "").trim();
    if (!bnTrim || !enTrim) {
      const msg = "AI প্রস্তাব পেতে আগে বাংলা ও ইংরেজি উভয় নাম পূরণ করুন।";
      setArabicNotes((cur) => ({ ...cur, [key]: msg }));
      toast.warning(msg);
      return;
    }

    setSuggestingKey(key);
    setArabicNotes((cur) => ({ ...cur, [key]: "" }));
    try {
      const res = await requestArabic({
        data: {
          name_bn: bnTrim,
          name_en: enTrim,
          roleLabel,
        },
      });

      const suggested = String(res?.suggestion ?? "").trim();
      if (suggested && res?.status === "ai_suggested") {
        setForm((current) => ({
          ...current,
          [valueKey]: suggested,
          [statusKey]: "ai_suggested",
        }));
        setArabicNotes((cur) => ({
          ...cur,
          [key]:
            res?.note ||
            "AI প্রস্তাবটি যাচাই করুন। ঠিক থাকলে 'ঠিক আছে' চাপুন অথবা নিজে সংশোধন করুন।",
        }));
        toast.info("AI আরবি নামের প্রস্তাব দিয়েছে — অনুগ্রহ করে যাচাই করুন");
      } else {
        setForm((current) => ({
          ...current,
          [valueKey]: "",
          [statusKey]: "empty",
        }));
        const msg =
          res?.message || "নিশ্চিত হওয়া যায়নি। অনুগ্রহ করে নিজে আরবি নাম লিখুন।";
        setArabicNotes((cur) => ({ ...cur, [key]: msg }));
        toast.warning(msg);
      }
    } catch (err) {
      setForm((current) => ({
        ...current,
        [valueKey]: "",
        [statusKey]: "empty",
      }));
      const msg = friendlyError(
        err,
        "AI থেকে প্রস্তাব আনা যায়নি। অনুগ্রহ করে নিজে আরবি নাম লিখুন।"
      );
      setArabicNotes((cur) => ({ ...cur, [key]: msg }));
      toast.error(msg);
    } finally {
      setSuggestingKey("");
    }
  }

  function validate() {
    const next = {};
    const dakhila = form.dakhila_number.trim();
    const roll = form.roll_number.trim();
    const birthReg = form.birth_reg_number.trim();
    const nid = form.nid_number.trim();
    const name = form.name.trim();
    const className = form.class_name.trim();
    const phone = form.parent_phone.trim();
    const feeRaw = String(form.monthly_fee ?? "").trim();
    const feeNum = Number(feeRaw);

    if (!dakhila) next.dakhila_number = "দাখিলা নম্বর লিখুন।";
    if (!roll) next.roll_number = "রোল নম্বর লিখুন।";

    if (!birthReg) {
      next.birth_reg_number = "জন্ম নিবন্ধন নম্বর লিখুন।";
    } else if (!/^\d{17}$/.test(birthReg)) {
      next.birth_reg_number = "জন্ম নিবন্ধন নম্বর অবশ্যই ১৭ সংখ্যার হতে হবে।";
    }

    if (nid && !/^\d{10}$/.test(nid)) {
      next.nid_number = "জাতীয় পরিচয়পত্র নম্বর অবশ্যই ১০ সংখ্যার হতে হবে।";
    }

    if (!name) {
      next.name = "শিক্ষার্থীর নাম লিখুন।";
    } else if (name.length > 120) {
      next.name = "নাম ১২০ অক্ষরের মধ্যে হতে হবে।";
    }

    if (!className) {
      next.class_name = "জামাতের নাম নির্বাচন করুন।";
    }

    if (feeRaw === "" || !Number.isFinite(feeNum) || feeNum < 0) {
      next.monthly_fee = "সঠিক নির্ধারিত মাসিক ফি লিখুন (০ বা তার বেশি)।";
    }

    if (phone && !/^[0-9+\-\s()]{6,20}$/.test(phone)) {
      next.parent_phone = "সঠিক ফোন নম্বর লিখুন (যেমন: 01XXXXXXXXX)।";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = {
        dakhila_number: form.dakhila_number.trim(),
        roll_number: form.roll_number.trim(),
        birth_reg_number: form.birth_reg_number.trim(),
        nid_number: form.nid_number.trim(),
        name: form.name.trim(),
        name_en: form.name_en.trim(),
        name_ar: form.name_ar.trim(),
        name_ar_status: initialStatus(form.name_ar, form.name_ar_status),
        father_name_bn: form.father_name_bn.trim(),
        father_name_en: form.father_name_en.trim(),
        father_name_ar: form.father_name_ar.trim(),
        father_name_ar_status: initialStatus(form.father_name_ar, form.father_name_ar_status),
        mother_name_bn: form.mother_name_bn.trim(),
        mother_name_en: form.mother_name_en.trim(),
        mother_name_ar: form.mother_name_ar.trim(),
        mother_name_ar_status: initialStatus(form.mother_name_ar, form.mother_name_ar_status),
        village: form.village.trim(),
        post_office: form.post_office.trim(),
        upazila: form.upazila.trim(),
        district: form.district.trim(),
        division: form.division,
        class_name: form.class_name,
        monthly_fee: Number(form.monthly_fee),
        parent_phone: form.parent_phone.trim(),
        residential_status: Boolean(form.residential_status),
      };

      if (isEditing) {
        await editStudent({ data: { id: student.id, ...payload } });
      } else {
        await addStudents({ data: { students: [payload] } });
      }

      toast.success("শিক্ষার্থী সংরক্ষিত হয়েছে");
      await navigate({ to: "/students" });
    } catch (err) {
      setSubmitError(friendlyError(err, "শিক্ষার্থী সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="card-soft w-full space-y-6 p-5 sm:p-7">
      {/* Registration & Academic IDs */}
      <div className="space-y-4">
        <h2 className="font-display text-lg text-foreground">ভর্তি ও পরিচয় তথ্য</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="student-dakhila">
              দাখিলা নম্বর <span className="text-destructive">*</span>
            </Label>
            <Input
              id="student-dakhila"
              type="text"
              value={form.dakhila_number}
              onChange={(e) => setField("dakhila_number", e.target.value)}
              placeholder="যেমন: 2026-001"
              className="h-11"
              disabled={saving}
              aria-invalid={Boolean(errors.dakhila_number)}
              required
            />
            {errors.dakhila_number && (
              <p role="alert" className="text-xs text-destructive">{errors.dakhila_number}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-roll">
              রোল নম্বর <span className="text-destructive">*</span>
            </Label>
            <Input
              id="student-roll"
              type="text"
              value={form.roll_number}
              onChange={(e) => setField("roll_number", e.target.value)}
              placeholder="যেমন: 01"
              className="h-11"
              disabled={saving}
              aria-invalid={Boolean(errors.roll_number)}
              required
            />
            {errors.roll_number && (
              <p role="alert" className="text-xs text-destructive">{errors.roll_number}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-birth-reg">
              জন্ম নিবন্ধন নম্বর (১৭ সংখ্যা) <span className="text-destructive">*</span>
            </Label>
            <Input
              id="student-birth-reg"
              type="text"
              inputMode="numeric"
              maxLength={17}
              value={form.birth_reg_number}
              onChange={(e) => setField("birth_reg_number", e.target.value.replace(/\D/g, ""))}
              placeholder="১৭ সংখ্যার নম্বর"
              className="h-11"
              disabled={saving}
              aria-invalid={Boolean(errors.birth_reg_number)}
              required
            />
            {errors.birth_reg_number && (
              <p role="alert" className="text-xs text-destructive">{errors.birth_reg_number}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-nid">জাতীয় পরিচয়পত্র নম্বর (১০ সংখ্যা)</Label>
            <Input
              id="student-nid"
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={form.nid_number}
              onChange={(e) => setField("nid_number", e.target.value.replace(/\D/g, ""))}
              placeholder="১০ সংখ্যার নম্বর (ঐচ্ছিক)"
              className="h-11"
              disabled={saving}
              aria-invalid={Boolean(errors.nid_number)}
            />
            {errors.nid_number && (
              <p role="alert" className="text-xs text-destructive">{errors.nid_number}</p>
            )}
          </div>
        </div>
      </div>

      {/* Student Name */}
      <div className="space-y-4 border-t border-border/60 pt-5">
        <h2 className="font-display text-lg text-foreground">শিক্ষার্থীর নাম</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="student-form-name">
              নাম (বাংলা) <span className="text-destructive">*</span>
            </Label>
            <Input
              id="student-form-name"
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="যেমন: আবদুল্লাহ আল মামুন"
              className="h-11"
              disabled={saving}
              aria-invalid={Boolean(errors.name)}
              required
            />
            {errors.name && (
              <p role="alert" className="text-xs text-destructive">{errors.name}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-form-name-en">নাম (ইংরেজি)</Label>
            <Input
              id="student-form-name-en"
              type="text"
              value={form.name_en}
              onChange={(e) => setField("name_en", e.target.value)}
              placeholder="e.g. Abdullah Al Mamun"
              className="h-11"
              disabled={saving}
            />
          </div>
        </div>

        <ArabicNameField
          id="student-form-name-ar"
          label="নাম (আরবি)"
          value={form.name_ar}
          status={form.name_ar_status}
          suggesting={suggestingKey === "student"}
          disabled={saving}
          note={arabicNotes.student}
          onChangeValue={(v) => handleArabicManualChange("name_ar", "name_ar_status", "student", v)}
          onVerify={() => handleVerifyArabic("name_ar_status", "student")}
          onSuggest={() =>
            handleSuggestArabic({
              key: "student",
              bnName: form.name,
              enName: form.name_en,
              valueKey: "name_ar",
              statusKey: "name_ar_status",
              roleLabel: "শিক্ষার্থী",
            })
          }
        />
      </div>

      {/* Father Info */}
      <div className="space-y-3 border-t border-border/60 pt-5">
        <h2 className="font-display text-lg text-foreground">পিতার তথ্য (ঐচ্ছিক)</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="student-form-father-bn">পিতার নাম (বাংলা)</Label>
            <Input
              id="student-form-father-bn"
              type="text"
              value={form.father_name_bn}
              onChange={(e) => setField("father_name_bn", e.target.value)}
              placeholder="যেমন: মুহাম্মদ ইব্রাহীম"
              className="h-11"
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-form-father-en">পিতার নাম (ইংরেজি)</Label>
            <Input
              id="student-form-father-en"
              type="text"
              value={form.father_name_en}
              onChange={(e) => setField("father_name_en", e.target.value)}
              placeholder="e.g. Muhammad Ibrahim"
              className="h-11"
              disabled={saving}
            />
          </div>
        </div>

        <ArabicNameField
          id="student-form-father-ar"
          label="পিতার নাম (আরবি)"
          value={form.father_name_ar}
          status={form.father_name_ar_status}
          suggesting={suggestingKey === "father"}
          disabled={saving}
          note={arabicNotes.father}
          onChangeValue={(v) =>
            handleArabicManualChange("father_name_ar", "father_name_ar_status", "father", v)
          }
          onVerify={() => handleVerifyArabic("father_name_ar_status", "father")}
          onSuggest={() =>
            handleSuggestArabic({
              key: "father",
              bnName: form.father_name_bn,
              enName: form.father_name_en,
              valueKey: "father_name_ar",
              statusKey: "father_name_ar_status",
              roleLabel: "শিক্ষার্থীর পিতা",
            })
          }
        />
      </div>

      {/* Mother Info */}
      <div className="space-y-3 border-t border-border/60 pt-5">
        <h2 className="font-display text-lg text-foreground">মাতার তথ্য (ঐচ্ছিক)</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="student-form-mother-bn">মাতার নাম (বাংলা)</Label>
            <Input
              id="student-form-mother-bn"
              type="text"
              value={form.mother_name_bn}
              onChange={(e) => setField("mother_name_bn", e.target.value)}
              placeholder="যেমন: ফাতেমা বেগম"
              className="h-11"
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-form-mother-en">মাতার নাম (ইংরেজি)</Label>
            <Input
              id="student-form-mother-en"
              type="text"
              value={form.mother_name_en}
              onChange={(e) => setField("mother_name_en", e.target.value)}
              placeholder="e.g. Fatema Begum"
              className="h-11"
              disabled={saving}
            />
          </div>
        </div>

        <ArabicNameField
          id="student-form-mother-ar"
          label="মাতার নাম (আরবি)"
          value={form.mother_name_ar}
          status={form.mother_name_ar_status}
          suggesting={suggestingKey === "mother"}
          disabled={saving}
          note={arabicNotes.mother}
          onChangeValue={(v) =>
            handleArabicManualChange("mother_name_ar", "mother_name_ar_status", "mother", v)
          }
          onVerify={() => handleVerifyArabic("mother_name_ar_status", "mother")}
          onSuggest={() =>
            handleSuggestArabic({
              key: "mother",
              bnName: form.mother_name_bn,
              enName: form.mother_name_en,
              valueKey: "mother_name_ar",
              statusKey: "mother_name_ar_status",
              roleLabel: "শিক্ষার্থীর মাতা",
            })
          }
        />
      </div>

      {/* Address Info */}
      <div className="space-y-4 border-t border-border/60 pt-5">
        <h2 className="font-display text-lg text-foreground">ঠিকানা</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="student-village">গ্রাম</Label>
            <Input
              id="student-village"
              type="text"
              value={form.village}
              onChange={(e) => setField("village", e.target.value)}
              placeholder="গ্রামের নাম"
              className="h-11"
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-post">ডাকঘর</Label>
            <Input
              id="student-post"
              type="text"
              value={form.post_office}
              onChange={(e) => setField("post_office", e.target.value)}
              placeholder="ডাকঘরের নাম"
              className="h-11"
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-upazila">উপজেলা</Label>
            <Input
              id="student-upazila"
              type="text"
              value={form.upazila}
              onChange={(e) => setField("upazila", e.target.value)}
              placeholder="উপজেলা"
              className="h-11"
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-district">জেলা</Label>
            <Input
              id="student-district"
              type="text"
              value={form.district}
              onChange={(e) => setField("district", e.target.value)}
              placeholder="জেলা"
              className="h-11"
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-division">বিভাগ</Label>
            <select
              id="student-division"
              value={form.division}
              onChange={(e) => setField("division", e.target.value)}
              className={selectClass}
              disabled={saving}
            >
              <option value="">নির্বাচন করুন</option>
              {DIVISIONS.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Jamat, Monthly Fee, Phone & Residential */}
      <div className="space-y-4 border-t border-border/60 pt-5">
        <h2 className="font-display text-lg text-foreground">জামাত, ফি ও যোগাযোগ</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="student-form-class">
              জামাতের নাম <span className="text-destructive">*</span>
            </Label>
            <select
              id="student-form-class"
              value={form.class_name}
              onChange={(e) => setField("class_name", e.target.value)}
              className={selectClass}
              disabled={saving}
              aria-invalid={Boolean(errors.class_name)}
              required
            >
              <option value="">জামাত নির্বাচন করুন</option>
              {JAMAT_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {errors.class_name && (
              <p role="alert" className="text-xs text-destructive">{errors.class_name}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-monthly-fee">
              নির্ধারিত মাসিক ফি (৳) <span className="text-destructive">*</span>
            </Label>
            <Input
              id="student-monthly-fee"
              type="number"
              min="0"
              step="1"
              value={form.monthly_fee}
              onChange={(e) => setField("monthly_fee", e.target.value)}
              placeholder="যেমন: 1500"
              className="h-11"
              disabled={saving}
              aria-invalid={Boolean(errors.monthly_fee)}
              required
            />
            {errors.monthly_fee && (
              <p role="alert" className="text-xs text-destructive">{errors.monthly_fee}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student-form-phone">অভিভাবকের ফোন</Label>
            <Input
              id="student-form-phone"
              type="text"
              inputMode="tel"
              value={form.parent_phone}
              onChange={(e) => setField("parent_phone", e.target.value)}
              placeholder="01XXXXXXXXX (ঐচ্ছিক)"
              className="h-11"
              disabled={saving}
              aria-invalid={Boolean(errors.parent_phone)}
            />
            {errors.parent_phone && (
              <p role="alert" className="text-xs text-destructive">{errors.parent_phone}</p>
            )}
          </div>
        </div>

        <label
          htmlFor="student-form-residential"
          className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border/70 bg-secondary/40 px-4 py-3.5"
        >
          <input
            id="student-form-residential"
            type="checkbox"
            checked={form.residential_status}
            onChange={(e) => setField("residential_status", e.target.checked)}
            disabled={saving}
            className="h-4.5 w-4.5 accent-primary"
          />
          <div>
            <span className="block text-sm font-medium text-foreground">আবাসিক?</span>
            <span className="block text-[11px] text-muted-foreground">
              শিক্ষার্থী মাদরাসার আবাসিকে থাকলে টিক দিন
            </span>
          </div>
        </label>
      </div>

      {submitError && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {submitError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <Link
          to="/students"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          তালিকায় ফিরুন
        </Link>

        <Button type="submit" disabled={saving} className="h-11 w-full gap-2 rounded-2xl px-6 sm:w-auto">
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              সংরক্ষণ হচ্ছে...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              {isEditing ? "আপডেট করুন" : "সংরক্ষণ করুন"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
