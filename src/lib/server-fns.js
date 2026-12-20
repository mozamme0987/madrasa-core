import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { z } from "zod";
import { waitForCurrentUser } from "@/lib/AuthContext";
import { ensureFirebase } from "@/lib/firebase";

const DEFAULT_CATEGORIES = ["আবাসিক", "খাবার", "দান", "বৃত্তি"];
export const FORBIDDEN_MESSAGE = "এই পেজে আপনার অনুমতি নেই";

const unwrap = (arg) =>
  arg && typeof arg === "object" && Object.prototype.hasOwnProperty.call(arg, "data")
    ? arg.data
    : arg;

function forbiddenError() {
  return Object.assign(new Error(FORBIDDEN_MESSAGE), { status: 403, code: "FORBIDDEN" });
}

function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

function withId(snap) {
  if (!snap || !snap.exists()) return null;
  const data = snap.data() || {};
  return {
    id: snap.id,
    ...data,
    created_date: data.created_date || data.created_at || "",
  };
}

function docsToArray(snapshot) {
  return snapshot.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      ...data,
      created_date: data.created_date || data.created_at || "",
    };
  });
}

function sortByDateDesc(items, field = "created_at") {
  return [...items].sort((a, b) => {
    const da = new Date(a[field] || a.created_date || a.created_at || 0).getTime();
    const db = new Date(b[field] || b.created_date || b.created_at || 0).getTime();
    return db - da;
  });
}

function sortByNameAsc(items) {
  return [...items].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), "bn")
  );
}

async function commitOperations(db, operations) {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = operations.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.type === "set") batch.set(op.ref, op.data);
      else if (op.type === "update") batch.update(op.ref, op.data);
      else if (op.type === "delete") batch.delete(op.ref);
    }
    await batch.commit();
  }
}

async function requireUser() {
  ensureFirebase();
  const user = await waitForCurrentUser();
  if (!user || !user.email) {
    throw Object.assign(new Error("আপনার লগইনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।"), {
      status: 401,
    });
  }
  return user;
}

async function getMemberContext(db, email) {
  const emailLower = normalizeEmail(email);
  if (!emailLower) return { organization: null, role: null, membership: null };

  let membershipSnap = null;
  try {
    membershipSnap = await getDoc(doc(db, "memberships", emailLower));
  } catch {
    return { organization: null, role: null, membership: null };
  }
  if (!membershipSnap.exists()) {
    return { organization: null, role: null, membership: null };
  }
  const membership = withId(membershipSnap);

  let organization = null;
  try {
    const orgSnap = await getDoc(doc(db, "organizations", membership.organization_id));
    organization = withId(orgSnap);
  } catch {
    organization = null;
  }
  return { organization, role: membership.role, membership };
}

async function requireMemberOrg(db, email) {
  const ctx = await getMemberContext(db, email);
  if (!ctx.organization || !ctx.membership) {
    throw new Error("প্রথমে আপনার প্রতিষ্ঠান তৈরি করুন।");
  }
  return ctx;
}

async function requireAdminOrg(db, email) {
  const ctx = await requireMemberOrg(db, email);
  if (ctx.role !== "admin") {
    throw forbiddenError();
  }
  return ctx;
}

async function getScopedDoc(db, collectionName, id, organizationId) {
  try {
    const snap = await getDoc(doc(db, collectionName, id));
    if (!snap.exists()) return null;
    const record = withId(snap);
    if (!record || record.organization_id !== organizationId) return null;
    return record;
  } catch {
    return null;
  }
}

async function queryByOrg(db, collectionName, orgId, extraWhere = []) {
  const constraints = [where("organization_id", "==", orgId), ...extraWhere];
  const snap = await getDocs(query(collection(db, collectionName), ...constraints));
  return docsToArray(snap);
}

// The signed-in user's madrasa (organization) and their role from memberships.
export async function getMyOrganization() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization, role } = await getMemberContext(db, user.email);
  return { organization, role };
}

// Loads organization, fee categories, and students for the 3-step onboarding wizard.
export async function getOnboardingData() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization, role } = await getMemberContext(db, user.email);
  if (!organization) {
    return { organization: null, role: null, categories: [], students: [] };
  }
  if (role !== "admin") {
    throw forbiddenError();
  }
  const [categories, students] = await Promise.all([
    queryByOrg(db, "feeCategories", organization.id),
    queryByOrg(db, "students", organization.id),
  ]);
  return {
    organization,
    role,
    categories,
    students: sortByDateDesc(students),
  };
}

const orgSchema = z.object({
  name: z.string().min(2).max(120),
  address: z.string().max(300).optional(),
  phone: z.string().max(40).optional(),
});

// Registration step two: creates the madrasa, makes the caller its admin,
// seeds the usual fee categories and links the user to the organization.
export async function createOrganization(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = orgSchema.parse(unwrap(rawInput));
  const userEmail = normalizeEmail(user.email);

  const existing = await getMemberContext(db, userEmail);
  if (existing.membership) {
    throw new Error("আপনার একটি প্রতিষ্ঠান ইতিমধ্যে নিবন্ধিত আছে।");
  }

  const now = new Date().toISOString();
  const orgRef = doc(collection(db, "organizations"));
  const orgPayload = {
    name: data.name.trim(),
    address: (data.address || "").trim(),
    phone: (data.phone || "").trim(),
    owner_uid: user.uid,
    owner_email: userEmail,
    ai_provider: "openai",
    created_at: now,
  };
  await setDoc(orgRef, orgPayload);

  await setDoc(doc(db, "memberships", userEmail), {
    user_email: userEmail,
    organization_id: orgRef.id,
    role: "admin",
    created_at: now,
  });

  await commitOperations(
    db,
    DEFAULT_CATEGORIES.map((name) => ({
      type: "set",
      ref: doc(collection(db, "feeCategories")),
      data: {
        organization_id: orgRef.id,
        name,
        default_amount: 0,
      },
    }))
  );

  await setDoc(
    doc(db, "users", user.uid),
    {
      email: userEmail,
      organization_id: orgRef.id,
      onboarding_tour_completed: false,
      created_at: now,
    },
    { merge: true }
  );

  return { organization: { id: orgRef.id, ...orgPayload }, role: "admin" };
}

// Admin-only: updates organization details.
export async function updateOrganization(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = orgSchema.parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const updates = {
    name: data.name.trim(),
    address: (data.address || "").trim(),
    phone: (data.phone || "").trim(),
  };
  await updateDoc(doc(db, "organizations", organization.id), updates);
  return { organization: { ...organization, ...updates } };
}

const saveFeeCategoriesSchema = z.object({
  categories: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1).max(80),
        default_amount: z.number().min(0).max(10000000),
      })
    )
    .min(1)
    .max(50),
});

// Admin-only: syncs fee categories (update existing, create new, remove deleted).
export async function saveFeeCategories(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = saveFeeCategoriesSchema.parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const existing = await queryByOrg(db, "feeCategories", organization.id);
  const existingIds = new Set(existing.map((c) => c.id));
  const keepIds = new Set();
  const ops = [];

  for (const item of data.categories) {
    const name = item.name.trim();
    const defaultAmount = Number.isFinite(item.default_amount)
      ? Math.max(0, item.default_amount)
      : 0;
    if (!name) continue;
    if (item.id && existingIds.has(item.id)) {
      keepIds.add(item.id);
      ops.push({
        type: "update",
        ref: doc(db, "feeCategories", item.id),
        data: { name, default_amount: defaultAmount },
      });
    } else {
      ops.push({
        type: "set",
        ref: doc(collection(db, "feeCategories")),
        data: {
          organization_id: organization.id,
          name,
          default_amount: defaultAmount,
        },
      });
    }
  }

  for (const old of existing) {
    if (!keepIds.has(old.id)) {
      ops.push({ type: "delete", ref: doc(db, "feeCategories", old.id) });
    }
  }

  await commitOperations(db, ops);
  const refreshed = await queryByOrg(db, "feeCategories", organization.id);
  return { categories: refreshed };
}

const arabicStatusEnum = z.enum(["empty", "ai_suggested", "verified", "manual"]);

function cleanArabicStatus(value, status) {
  if (!String(value ?? "").trim()) return "empty";
  if (["ai_suggested", "verified", "manual"].includes(status)) return status;
  return "manual";
}

const studentFieldsSchema = z.object({
  name: z.string().min(1).max(120),
  name_en: z.string().max(120).optional(),
  name_ar: z.string().max(160).optional(),
  name_ar_status: arabicStatusEnum.optional(),
  father_name_bn: z.string().max(120).optional(),
  father_name_en: z.string().max(120).optional(),
  father_name_ar: z.string().max(160).optional(),
  father_name_ar_status: arabicStatusEnum.optional(),
  mother_name_bn: z.string().max(120).optional(),
  mother_name_en: z.string().max(120).optional(),
  mother_name_ar: z.string().max(160).optional(),
  mother_name_ar_status: arabicStatusEnum.optional(),
  dakhila_number: z.string().max(60).optional(),
  roll_number: z.string().max(40).optional(),
  birth_reg_number: z.string().max(20).optional(),
  nid_number: z.string().max(20).optional(),
  village: z.string().max(120).optional(),
  post_office: z.string().max(120).optional(),
  upazila: z.string().max(120).optional(),
  district: z.string().max(120).optional(),
  division: z.string().max(60).optional(),
  monthly_fee: z.number().min(0).max(10000000).optional(),
  class_name: z.string().min(1).max(160),
  parent_phone: z.string().max(40).optional(),
  residential_status: z.boolean().optional(),
});

function buildStudentPayload(s) {
  const nameAr = (s.name_ar || "").trim();
  const fatherAr = (s.father_name_ar || "").trim();
  const motherAr = (s.mother_name_ar || "").trim();
  return {
    name: s.name.trim(),
    name_en: (s.name_en || "").trim(),
    name_ar: nameAr,
    name_ar_status: cleanArabicStatus(nameAr, s.name_ar_status),
    father_name_bn: (s.father_name_bn || "").trim(),
    father_name_en: (s.father_name_en || "").trim(),
    father_name_ar: fatherAr,
    father_name_ar_status: cleanArabicStatus(fatherAr, s.father_name_ar_status),
    mother_name_bn: (s.mother_name_bn || "").trim(),
    mother_name_en: (s.mother_name_en || "").trim(),
    mother_name_ar: motherAr,
    mother_name_ar_status: cleanArabicStatus(motherAr, s.mother_name_ar_status),
    dakhila_number: (s.dakhila_number || "").trim(),
    roll_number: (s.roll_number || "").trim(),
    birth_reg_number: (s.birth_reg_number || "").trim(),
    nid_number: (s.nid_number || "").trim(),
    village: (s.village || "").trim(),
    post_office: (s.post_office || "").trim(),
    upazila: (s.upazila || "").trim(),
    district: (s.district || "").trim(),
    division: (s.division || "").trim(),
    monthly_fee: Number.isFinite(Number(s.monthly_fee)) ? Math.max(0, Number(s.monthly_fee)) : 0,
    class_name: s.class_name.trim(),
    parent_phone: (s.parent_phone || "").trim(),
    residential_status: Boolean(s.residential_status),
  };
}

// Admin-only: adds one or more students to the caller's organization.
export async function addOnboardingStudents(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ students: z.array(studentFieldsSchema).min(1).max(500) }).parse(
    unwrap(rawInput)
  );
  const { organization } = await requireAdminOrg(db, user.email);

  const now = new Date().toISOString();
  const created = [];
  const ops = data.students.map((s) => {
    const newRef = doc(collection(db, "students"));
    const record = {
      organization_id: organization.id,
      ...buildStudentPayload(s),
      created_at: now,
    };
    created.push({ id: newRef.id, ...record });
    return { type: "set", ref: newRef, data: record };
  });

  await commitOperations(db, ops);
  return { created, count: created.length };
}

// Admin-only: bulk CSV import with per-row validation and partial failure reporting.
export async function importStudentsBulk(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      students: z
        .array(
          z.object({
            name: z.string().optional(),
            class_name: z.string().optional(),
            parent_phone: z.string().optional(),
            residential_status: z.boolean().optional(),
          })
        )
        .min(1)
        .max(1000),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const now = new Date().toISOString();
  const ops = [];
  let failed = 0;

  for (const row of data.students) {
    const name = String(row.name ?? "").trim();
    const className = String(row.class_name ?? "").trim();
    if (!name || !className || name.length > 120 || className.length > 160) {
      failed += 1;
      continue;
    }
    ops.push({
      type: "set",
      ref: doc(collection(db, "students")),
      data: {
        organization_id: organization.id,
        name,
        class_name: className,
        parent_phone: String(row.parent_phone ?? "").trim().slice(0, 40),
        residential_status: Boolean(row.residential_status),
        monthly_fee: 0,
        name_ar_status: "empty",
        father_name_ar_status: "empty",
        mother_name_ar_status: "empty",
        created_at: now,
      },
    });
  }

  let succeeded = 0;
  if (ops.length > 0) {
    try {
      await commitOperations(db, ops);
      succeeded = ops.length;
    } catch {
      for (const op of ops) {
        try {
          await setDoc(op.ref, op.data);
          succeeded += 1;
        } catch {
          failed += 1;
        }
      }
    }
  }

  return { succeeded, failed };
}

// Dashboard data scoped by Membership organization_id. Fee data returned only for admins.
export async function getDashboardData(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(unwrap(rawInput));
  const { organization, role } = await getMemberContext(db, user.email);

  if (!organization) {
    return {
      organization: null,
      role: null,
      studentCount: 0,
      collected: 0,
      due: 0,
      dueCount: 0,
      memorized: 0,
      hifzAvgPercent: 0,
      recentFees: [],
      recentHifz: [],
    };
  }

  const orgId = organization.id;
  const [students, allHifzRaw] = await Promise.all([
    queryByOrg(db, "students", orgId),
    queryByOrg(db, "hifzRecords", orgId),
  ]);

  const names = new Map(students.map((s) => [s.id, s.name]));
  const allHifz = sortByDateDesc(allHifzRaw, "recorded_at");

  const latestByStudentPara = new Map();
  for (const rec of allHifz) {
    const para = Number(rec.para_number);
    if (!rec.student_id || para < 1 || para > 30) continue;
    const key = `${rec.student_id}:${para}`;
    if (!latestByStudentPara.has(key)) {
      latestByStudentPara.set(key, rec.status);
    }
  }

  let totalMemorizedParas = 0;
  for (const status of latestByStudentPara.values()) {
    if (status === "memorized") totalMemorizedParas += 1;
  }

  const hifzAvgPercent =
    students.length > 0
      ? Math.min(100, Math.round((totalMemorizedParas / (students.length * 30)) * 100))
      : 0;

  const recentHifz = allHifz.slice(0, 5).map((record) => ({
    id: record.id,
    studentName: names.get(record.student_id) || "শিক্ষার্থী",
    para_number: record.para_number,
    surah_name: record.surah_name,
    status: record.status,
  }));

  if (role !== "admin") {
    return {
      organization,
      role,
      studentCount: students.length,
      collected: 0,
      due: 0,
      dueCount: 0,
      memorized: totalMemorizedParas,
      hifzAvgPercent,
      recentFees: [],
      recentHifz,
    };
  }

  const [allFeesRaw, categories] = await Promise.all([
    queryByOrg(db, "feeRecords", orgId),
    queryByOrg(db, "feeCategories", orgId),
  ]);

  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
  const allFees = sortByDateDesc(allFeesRaw, "recorded_at");
  const monthFees = allFees.filter((r) => r.month === data.month);
  const collected = monthFees
    .filter((r) => r.status === "paid")
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const dueRecords = monthFees.filter((r) => r.status === "due");
  const due = dueRecords.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return {
    organization,
    role,
    studentCount: students.length,
    collected,
    due,
    dueCount: dueRecords.length,
    memorized: totalMemorizedParas,
    hifzAvgPercent,
    recentFees: allFees.slice(0, 5).map((record) => ({
      id: record.id,
      studentName: names.get(record.student_id) || "শিক্ষার্থী",
      categoryName: categoryNames.get(record.category_id) || "ফি",
      amount: record.amount,
      month: record.month,
      status: record.status,
    })),
    recentHifz,
  };
}

// Read-only for teachers, full access for admins.
export async function listStudents() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization, role } = await getMemberContext(db, user.email);
  if (!organization) return { students: [], role: null };
  const students = await queryByOrg(db, "students", organization.id);
  return { students: sortByDateDesc(students), role };
}

// Admin-only: fetch a single student belonging to the caller's organization.
export async function getStudentById(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ id: z.string().min(1) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const student = await getScopedDoc(db, "students", data.id, organization.id);
  if (!student) {
    throw new Error("শিক্ষার্থী পাওয়া যায়নি।");
  }
  return { student };
}

// Admin-only: update a student belonging to the caller's organization.
export async function updateStudent(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = studentFieldsSchema.extend({ id: z.string().min(1) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const existing = await getScopedDoc(db, "students", data.id, organization.id);
  if (!existing) {
    throw forbiddenError();
  }

  const updates = buildStudentPayload(data);
  await updateDoc(doc(db, "students", data.id), updates);
  return { student: { ...existing, ...updates } };
}

// Admin-only: delete a student belonging to the caller's organization (cascade children).
export async function deleteStudent(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ id: z.string().min(1) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const existing = await getScopedDoc(db, "students", data.id, organization.id);
  if (!existing) {
    throw forbiddenError();
  }

  const [studentFees, studentHifz] = await Promise.all([
    queryByOrg(db, "feeRecords", organization.id, [where("student_id", "==", data.id)]),
    queryByOrg(db, "hifzRecords", organization.id, [where("student_id", "==", data.id)]),
  ]);

  const ops = [
    ...studentFees.map((fee) => ({ type: "delete", ref: doc(db, "feeRecords", fee.id) })),
    ...studentHifz.map((hifz) => ({ type: "delete", ref: doc(db, "hifzRecords", hifz.id) })),
    { type: "delete", ref: doc(db, "students", data.id) },
  ];
  await commitOperations(db, ops);
  return { ok: true };
}

// Allowed for both admin and teacher — scoped strictly by Membership organization_id.
export async function listHifzData() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization, role } = await getMemberContext(db, user.email);
  if (!organization) return { records: [], students: [], role: null };
  const [records, students] = await Promise.all([
    queryByOrg(db, "hifzRecords", organization.id),
    queryByOrg(db, "students", organization.id),
  ]);
  return {
    records: sortByDateDesc(records, "recorded_at"),
    students: sortByNameAsc(students),
    role,
  };
}

// Allowed for both admin and teacher: create or edit HifzRecords strictly within caller's organization.
export async function saveHifzRecord(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      id: z.string().optional(),
      student_id: z.string().min(1),
      para_number: z.number().int().min(1).max(30),
      surah_name: z.string().max(120).optional(),
      status: z.enum(["memorized", "needs_revision"]),
      recorded_at: z.string().optional(),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireMemberOrg(db, user.email);

  const student = await getScopedDoc(db, "students", data.student_id, organization.id);
  if (!student) {
    throw forbiddenError();
  }

  let recordedAt = new Date().toISOString();
  if (data.recorded_at) {
    const parsed = new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(data.recorded_at)
        ? `${data.recorded_at}T12:00:00.000Z`
        : data.recorded_at
    );
    if (!Number.isNaN(parsed.getTime())) {
      recordedAt = parsed.toISOString();
    }
  }

  const payload = {
    student_id: data.student_id,
    para_number: data.para_number,
    surah_name: (data.surah_name || "").trim(),
    status: data.status,
    recorded_at: recordedAt,
  };

  if (data.id) {
    const existing = await getScopedDoc(db, "hifzRecords", data.id, organization.id);
    if (!existing) throw forbiddenError();
    await updateDoc(doc(db, "hifzRecords", data.id), payload);
    return { record: { ...existing, ...payload } };
  }

  const newData = { organization_id: organization.id, ...payload };
  const refDoc = await addDoc(collection(db, "hifzRecords"), newData);
  return { record: { id: refDoc.id, ...newData } };
}

// Allowed for both admin and teacher: delete HifzRecords strictly within caller's organization.
export async function deleteHifzRecord(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ id: z.string().min(1) }).parse(unwrap(rawInput));
  const { organization } = await requireMemberOrg(db, user.email);

  const existing = await getScopedDoc(db, "hifzRecords", data.id, organization.id);
  if (!existing) throw forbiddenError();
  await deleteDoc(doc(db, "hifzRecords", data.id));
  return { ok: true };
}

// Admin-only: FeeCategories management with FeeRecords usage counts.
export async function listFeeCategoriesWithCounts() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization } = await requireAdminOrg(db, user.email);
  const [categories, fees] = await Promise.all([
    queryByOrg(db, "feeCategories", organization.id),
    queryByOrg(db, "feeRecords", organization.id),
  ]);

  const counts = new Map();
  for (const fee of fees) {
    if (!fee.category_id) continue;
    counts.set(fee.category_id, (counts.get(fee.category_id) || 0) + 1);
  }

  return {
    categories: categories.map((cat) => ({
      ...cat,
      recordCount: counts.get(cat.id) || 0,
      isDefault: DEFAULT_CATEGORIES.includes(String(cat.name || "").trim()),
    })),
  };
}

export async function upsertFeeCategory(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      id: z.string().optional(),
      name: z.string().min(1).max(80),
      default_amount: z.number().min(0).max(10000000),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const payload = {
    name: data.name.trim(),
    default_amount: Number.isFinite(data.default_amount) ? Math.max(0, data.default_amount) : 0,
  };

  if (data.id) {
    const existing = await getScopedDoc(db, "feeCategories", data.id, organization.id);
    if (!existing) throw forbiddenError();
    await updateDoc(doc(db, "feeCategories", data.id), payload);
    return { category: { ...existing, ...payload } };
  }

  const newData = { organization_id: organization.id, ...payload };
  const refDoc = await addDoc(collection(db, "feeCategories"), newData);
  return { category: { id: refDoc.id, ...newData } };
}

export async function deleteFeeCategory(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ id: z.string().min(1) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const existing = await getScopedDoc(db, "feeCategories", data.id, organization.id);
  if (!existing) throw forbiddenError();

  const relatedFees = await queryByOrg(db, "feeRecords", organization.id, [
    where("category_id", "==", data.id),
  ]);

  const isDefault = DEFAULT_CATEGORIES.includes(String(existing.name || "").trim());
  if (isDefault && relatedFees.length > 0) {
    throw new Error("এই ডিফল্ট বিভাগে ফি রেকর্ড থাকায় এটি মুছে ফেলা যাবে না।");
  }

  const ops = [
    ...relatedFees.map((fee) => ({ type: "delete", ref: doc(db, "feeRecords", fee.id) })),
    { type: "delete", ref: doc(db, "feeCategories", data.id) },
  ];
  await commitOperations(db, ops);
  return { ok: true, deletedFees: relatedFees.length };
}

// Admin-only: fees listing, creation, and payment status updates.
export async function listFeesData(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);
  const orgId = organization.id;

  const [records, students, categories] = await Promise.all([
    queryByOrg(db, "feeRecords", orgId, [where("month", "==", data.month)]),
    queryByOrg(db, "students", orgId),
    queryByOrg(db, "feeCategories", orgId),
  ]);

  return {
    records: sortByDateDesc(records, "recorded_at"),
    students: sortByNameAsc(students),
    categories,
  };
}

export async function createFeeRecord(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      student_id: z.string().min(1),
      category_id: z.string().min(1),
      amount: z.number().min(0).max(10000000),
      status: z.enum(["paid", "due"]),
      month: z.string().regex(/^\d{4}-\d{2}$/),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const [student, category] = await Promise.all([
    getScopedDoc(db, "students", data.student_id, organization.id),
    getScopedDoc(db, "feeCategories", data.category_id, organization.id),
  ]);
  if (!student || !category) throw forbiddenError();

  const payload = {
    organization_id: organization.id,
    student_id: data.student_id,
    category_id: data.category_id,
    amount: data.amount,
    status: data.status,
    month: data.month,
    recorded_at: new Date().toISOString(),
  };
  const refDoc = await addDoc(collection(db, "feeRecords"), payload);
  return { record: { id: refDoc.id, ...payload } };
}

export async function markFeePaid(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ id: z.string().min(1) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const existing = await getScopedDoc(db, "feeRecords", data.id, organization.id);
  if (!existing) throw forbiddenError();
  await updateDoc(doc(db, "feeRecords", data.id), {
    status: "paid",
    recorded_at: new Date().toISOString(),
  });
  return { record: { ...existing, status: "paid" } };
}

// Admin-only: toggle a single student+category+month fee record between paid/due.
export async function toggleFeeStatus(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      student_id: z.string().min(1),
      category_id: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      status: z.enum(["paid", "due"]),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const [student, category, monthFees] = await Promise.all([
    getScopedDoc(db, "students", data.student_id, organization.id),
    getScopedDoc(db, "feeCategories", data.category_id, organization.id),
    queryByOrg(db, "feeRecords", organization.id, [where("month", "==", data.month)]),
  ]);

  if (!student || !category) throw forbiddenError();

  const existing = monthFees.find(
    (r) => r.student_id === data.student_id && r.category_id === data.category_id
  );
  const now = new Date().toISOString();

  if (existing) {
    await updateDoc(doc(db, "feeRecords", existing.id), {
      status: data.status,
      recorded_at: now,
    });
    return { record: { ...existing, status: data.status, recorded_at: now } };
  }

  const payload = {
    organization_id: organization.id,
    student_id: data.student_id,
    category_id: data.category_id,
    amount: Number(category.default_amount || 0),
    status: data.status,
    month: data.month,
    recorded_at: now,
  };
  const refDoc = await addDoc(collection(db, "feeRecords"), payload);
  return { record: { id: refDoc.id, ...payload } };
}

// Admin-only: mark every student in the organization as "paid" for one category+month.
export async function bulkMarkCategoryPaid(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      category_id: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}$/),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const [category, students, monthFees] = await Promise.all([
    getScopedDoc(db, "feeCategories", data.category_id, organization.id),
    queryByOrg(db, "students", organization.id),
    queryByOrg(db, "feeRecords", organization.id, [where("month", "==", data.month)]),
  ]);

  if (!category) throw forbiddenError();

  const existingByStudent = new Map();
  for (const rec of monthFees) {
    if (rec.category_id === data.category_id && !existingByStudent.has(rec.student_id)) {
      existingByStudent.set(rec.student_id, rec);
    }
  }

  const now = new Date().toISOString();
  const defaultAmount = Number(category.default_amount || 0);
  const ops = [];
  let updatedCount = 0;
  let createdCount = 0;

  for (const student of students) {
    const existing = existingByStudent.get(student.id);
    if (existing) {
      if (existing.status !== "paid") {
        ops.push({
          type: "update",
          ref: doc(db, "feeRecords", existing.id),
          data: { status: "paid", recorded_at: now },
        });
        updatedCount += 1;
      }
    } else {
      ops.push({
        type: "set",
        ref: doc(collection(db, "feeRecords")),
        data: {
          organization_id: organization.id,
          student_id: student.id,
          category_id: data.category_id,
          amount: defaultAmount,
          status: "paid",
          month: data.month,
          recorded_at: now,
        },
      });
      createdCount += 1;
    }
  }

  await commitOperations(db, ops);
  return { updatedCount, createdCount };
}

// Admin-only: monthly reports summary & history.
export async function getReportsData(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);
  const orgId = organization.id;

  const [students, categories, fees, hifz, reportsRaw] = await Promise.all([
    queryByOrg(db, "students", orgId),
    queryByOrg(db, "feeCategories", orgId),
    queryByOrg(db, "feeRecords", orgId, [where("month", "==", data.month)]),
    queryByOrg(db, "hifzRecords", orgId),
    queryByOrg(db, "reports", orgId),
  ]);

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const studentMap = new Map(students.map((s) => [s.id, s.name]));

  let paid = 0;
  let due = 0;
  const byCategoryMap = new Map();
  for (const fee of fees) {
    const amount = Number(fee.amount || 0);
    if (fee.status === "paid") paid += amount;
    else due += amount;
    const catName = categoryMap.get(fee.category_id) || "অন্যান্য";
    const cur = byCategoryMap.get(catName) || { name: catName, paid: 0, due: 0 };
    if (fee.status === "paid") cur.paid += amount;
    else cur.due += amount;
    byCategoryMap.set(catName, cur);
  }

  const feesByStudent = new Map();
  for (const fee of fees) {
    const list = feesByStudent.get(fee.student_id) || [];
    list.push({
      categoryName: categoryMap.get(fee.category_id) || "ফি",
      amount: Number(fee.amount || 0),
      status: fee.status === "paid" ? "paid" : "due",
    });
    feesByStudent.set(fee.student_id, list);
  }

  const hifzByStudent = new Map();
  for (const rec of hifz) {
    const list = hifzByStudent.get(rec.student_id) || [];
    list.push(rec);
    hifzByStudent.set(rec.student_id, list);
  }

  const studentReports = students.map((student) => {
    const sFees = feesByStudent.get(student.id) || [];
    let sPaid = 0;
    let sDue = 0;
    for (const f of sFees) {
      if (f.status === "paid") sPaid += f.amount;
      else sDue += f.amount;
    }

    const sHifz = sortByDateDesc(hifzByStudent.get(student.id) || [], "recorded_at");
    const latestByPara = new Map();
    const memorizedThisMonthSet = new Set();
    for (const rec of sHifz) {
      const num = Number(rec.para_number);
      if (num >= 1 && num <= 30 && !latestByPara.has(num)) {
        latestByPara.set(num, rec);
      }
      const recMonth = String(rec.recorded_at || rec.created_date || "").slice(0, 7);
      if (recMonth === data.month && rec.status === "memorized" && num >= 1 && num <= 30) {
        memorizedThisMonthSet.add(num);
      }
    }

    let totalMemorized = 0;
    let needsRevision = 0;
    for (const rec of latestByPara.values()) {
      if (rec.status === "memorized") totalMemorized += 1;
      else if (rec.status === "needs_revision") needsRevision += 1;
    }

    return {
      id: student.id,
      name: student.name,
      class_name: student.class_name,
      parent_phone: student.parent_phone || "",
      residential_status: Boolean(student.residential_status),
      fees: sFees,
      feeTotals: { total: sPaid + sDue, paid: sPaid, due: sDue },
      hifz: {
        memorizedThisMonth: memorizedThisMonthSet.size,
        totalMemorized,
        needsRevision,
      },
    };
  });

  return {
    organization,
    studentCount: students.length,
    summary: {
      total: paid + due,
      paid,
      due,
      feeCount: fees.length,
      memorizedCount: hifz.filter((r) => r.status === "memorized").length,
      revisionCount: hifz.filter((r) => r.status === "needs_revision").length,
    },
    byCategory: Array.from(byCategoryMap.values()),
    feeRows: fees.map((f) => ({
      studentName: studentMap.get(f.student_id) || "শিক্ষার্থী",
      categoryName: categoryMap.get(f.category_id) || "ফি",
      amount: Number(f.amount || 0),
      status: f.status,
      month: f.month,
    })),
    studentReports,
    reports: sortByDateDesc(reportsRaw, "generated_at"),
  };
}

// Admin-only: upload a generated Bengali PDF report to Firebase Storage and save Reports record.
export async function uploadAndSaveReport(rawInput) {
  const { db, storage } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      fileName: z.string().min(1).max(160),
      pdfBase64: z.string().min(10).max(18000000),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  if (!storage) {
    throw new Error(
      "Firebase Storage কনফিগার করা নেই। PDF ক্লাউডে সংরক্ষণ করতে VITE_FIREBASE_STORAGE_BUCKET সেট করুন।"
    );
  }

  const safeName = `${Date.now()}_${data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const binary = atob(data.pdfBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  const storagePath = `reports/${organization.id}/${safeName}`;
  const fileRef = ref(storage, storagePath);
  await uploadBytes(fileRef, bytes, { contentType: "application/pdf" });
  const fileUrl = await getDownloadURL(fileRef);

  const reportData = {
    organization_id: organization.id,
    month: data.month,
    file_url: fileUrl,
    storage_path: storagePath,
    generated_at: new Date().toISOString(),
  };
  const refDoc = await addDoc(collection(db, "reports"), reportData);
  return { report: { id: refDoc.id, ...reportData }, file_url: fileUrl };
}

export async function createReportRecord(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);
  const payload = {
    organization_id: organization.id,
    month: data.month,
    generated_at: new Date().toISOString(),
  };
  const refDoc = await addDoc(collection(db, "reports"), payload);
  return { report: { id: refDoc.id, ...payload } };
}

// Admin-only: settings & team member role management.
export async function getSettingsData() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization } = await requireAdminOrg(db, user.email);
  const [categories, members] = await Promise.all([
    queryByOrg(db, "feeCategories", organization.id),
    queryByOrg(db, "memberships", organization.id),
  ]);
  return {
    organization,
    categories,
    members,
    currentUserEmail: user.email,
  };
}

export async function saveMemberRole(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z
    .object({
      user_email: z.string().email(),
      role: z.enum(["admin", "teacher"]),
    })
    .parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);
  const targetEmail = normalizeEmail(data.user_email);

  if (targetEmail === normalizeEmail(user.email) && data.role !== "admin") {
    throw new Error("নিজের অ্যাডমিন রোল পরিবর্তন করা যাবে না।");
  }

  let existingSnap = null;
  try {
    existingSnap = await getDoc(doc(db, "memberships", targetEmail));
  } catch {
    throw new Error("এই ইমেইলটি ইতিমধ্যে অন্য একটি প্রতিষ্ঠানের সাথে যুক্ত।");
  }

  if (existingSnap && existingSnap.exists()) {
    const existing = withId(existingSnap);
    if (existing.organization_id !== organization.id) {
      throw new Error("এই ইমেইলটি ইতিমধ্যে অন্য একটি প্রতিষ্ঠানের সাথে যুক্ত।");
    }
    await updateDoc(doc(db, "memberships", targetEmail), { role: data.role });
    return { member: { ...existing, role: data.role } };
  }

  const memberPayload = {
    user_email: targetEmail,
    organization_id: organization.id,
    role: data.role,
    created_at: new Date().toISOString(),
  };
  await setDoc(doc(db, "memberships", targetEmail), memberPayload);
  return { member: { id: targetEmail, ...memberPayload } };
}

export async function removeMember(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ id: z.string().min(1) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);

  const existing = await getScopedDoc(db, "memberships", data.id, organization.id);
  if (!existing) throw forbiddenError();
  if (normalizeEmail(existing.user_email) === normalizeEmail(user.email)) {
    throw new Error("নিজের অ্যাকাউন্ট মুছে ফেলা যাবে না।");
  }
  await deleteDoc(doc(db, "memberships", data.id));
  return { ok: true };
}

// Admin-only: exports all organization data for CSV downloads & JSON backup.
export async function exportOrganizationData() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization } = await requireAdminOrg(db, user.email);
  const orgId = organization.id;

  const [memberships, feeCategories, students, feeRecords, hifzRecords, reports] =
    await Promise.all([
      queryByOrg(db, "memberships", orgId),
      queryByOrg(db, "feeCategories", orgId),
      queryByOrg(db, "students", orgId),
      queryByOrg(db, "feeRecords", orgId),
      queryByOrg(db, "hifzRecords", orgId),
      queryByOrg(db, "reports", orgId),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    organization,
    memberships,
    feeCategories,
    students,
    feeRecords,
    hifzRecords,
    reports,
  };
}

// Onboarding tour completion flag stored on the users/{uid} document.
export async function getTourStatus() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      return { completed: Boolean(snap.data()?.onboarding_tour_completed) };
    }
  } catch {
    // Fallback below
  }
  return { completed: false };
}

export async function completeOnboardingTour() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  try {
    await setDoc(
      doc(db, "users", user.uid),
      {
        email: normalizeEmail(user.email),
        onboarding_tour_completed: true,
      },
      { merge: true }
    );
  } catch {
    // Safe no-op
  }
  return { ok: true };
}

const DEMO_CATEGORIES = [
  { name: "আবাসিক", default_amount: 1500 },
  { name: "খাবার", default_amount: 800 },
  { name: "দান", default_amount: 0 },
  { name: "বৃত্তি", default_amount: 0 },
];

const DEMO_STUDENTS = [
  { name: "আব্দুল্লাহ আল মামুন", class_name: "হিফজুল কুরআন", phone: "01711203001", residential: true },
  { name: "মুহাম্মদ ইউসুফ", class_name: "হিফজুল কুরআন", phone: "01711203002", residential: false },
  { name: "রাশেদুল ইসলাম", class_name: "হিফজুল কুরআন", phone: "01711203003", residential: true },
  { name: "তাওহীদুল ইসলাম", class_name: "হিফজুল কুরআন", phone: "01711203004", residential: false },
  { name: "সাদমান সাকিব", class_name: "হিফজুল কুরআন", phone: "01711203005", residential: true },
  { name: "মোস্তাফিজুর রহমান", class_name: "নাজেরা", phone: "01812203006", residential: false },
  { name: "জুবায়ের আহমেদ", class_name: "নাজেরা", phone: "01812203007", residential: true },
  { name: "নাঈমুর রহমান", class_name: "নাজেরা", phone: "01812203008", residential: false },
  { name: "মাহমুদুল হাসান", class_name: "নাজেরা", phone: "01812203009", residential: true },
  { name: "তানভীর হোসেন", class_name: "নাজেরা", phone: "01812203010", residential: false },
  { name: "আরিফুল ইসলাম", class_name: "মক্তব বা নূরানী", phone: "01913203011", residential: true },
  { name: "হাবিবুর রহমান", class_name: "মক্তব বা নূরানী", phone: "01913203012", residential: false },
  { name: "আশরাফুল আলম", class_name: "মক্তব বা নূরানী", phone: "01913203013", residential: true },
  { name: "শহিদুল ইসলাম", class_name: "মক্তব বা নূরানী", phone: "01913203014", residential: false },
  { name: "ইমরান হোসেন", class_name: "মক্তব বা নূরানী", phone: "01913203015", residential: true },
  { name: "ফাহিম আহমেদ", class_name: "ইবতিদাইয়্যাহ (১ম–৫ম শ্রেণি)", phone: "01614203016", residential: false },
  { name: "সাজিদুর রহমান", class_name: "ইবতিদাইয়্যাহ (১ম–৫ম শ্রেণি)", phone: "01614203017", residential: true },
  { name: "আনাস বিন মালিক", class_name: "ইবতিদাইয়্যাহ (১ম–৫ম শ্রেণি)", phone: "01614203018", residential: false },
  { name: "সালমান ফারসি", class_name: "ইবতিদাইয়্যাহ (১ম–৫ম শ্রেণি)", phone: "01614203019", residential: true },
  { name: "ওমর ফারুক", class_name: "ইবতিদাইয়্যাহ (১ম–৫ম শ্রেণি)", phone: "01614203020", residential: false },
];

const DEMO_SURAHS = [
  "সূরা আল-ফাতিহা",
  "সূরা আল-বাকারা",
  "সূরা আলে ইমরান",
  "সূরা আন-নিসা",
  "সূরা আল-মায়িদাহ",
  "সূরা আল-আনআম",
  "সূরা আল-আরাফ",
  "সূরা আল-আনফাল",
  "সূরা আত-তাওবাহ",
  "সূরা ইউনুস",
  "সূরা হুদ",
  "সূরা ইউসুফ",
  "সূরা আর-রাদ",
  "সূরা ইবরাহীম",
  "সূরা আল-হিজর",
];

function monthKeyOffset(offsetMonths) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Admin-only: seeds demo madrasa data scoped strictly to the caller's organization.
export async function seedDemoData(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ renameToDemo: z.boolean().optional() }).optional().parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);
  const orgId = organization.id;
  const now = new Date();

  if (data?.renameToDemo) {
    await updateDoc(doc(db, "organizations", orgId), { name: "ডেমো মাদ্রাসা" });
  }

  // 1. Ensure 4 demo feeCategories
  const existingCats = await queryByOrg(db, "feeCategories", orgId);
  const catByName = new Map(existingCats.map((c) => [String(c.name || "").trim(), c]));
  const ensuredCats = [];
  const catOps = [];
  for (const def of DEMO_CATEGORIES) {
    const existing = catByName.get(def.name);
    if (existing) {
      catOps.push({
        type: "update",
        ref: doc(db, "feeCategories", existing.id),
        data: { default_amount: def.default_amount },
      });
      ensuredCats.push({ ...existing, default_amount: def.default_amount });
    } else {
      const catRef = doc(collection(db, "feeCategories"));
      const payload = { organization_id: orgId, name: def.name, default_amount: def.default_amount };
      catOps.push({ type: "set", ref: catRef, data: payload });
      ensuredCats.push({ id: catRef.id, ...payload });
    }
  }
  await commitOperations(db, catOps);

  // 2. Create 20 demo Students
  const createdStudents = [];
  const studentOps = DEMO_STUDENTS.map((s, idx) => {
    const sRef = doc(collection(db, "students"));
    const record = {
      organization_id: orgId,
      name: s.name,
      class_name: s.class_name,
      parent_phone: s.phone,
      residential_status: s.residential,
      roll_number: String(idx + 1),
      dakhila_number: `D-${1001 + idx}`,
      monthly_fee: s.residential ? 2300 : 800,
      name_ar_status: "empty",
      father_name_ar_status: "empty",
      mother_name_ar_status: "empty",
      created_at: now.toISOString(),
    };
    createdStudents.push({ id: sRef.id, ...record });
    return { type: "set", ref: sRef, data: record };
  });

  // 3. Create FeeRecords for last 2 months
  const months = [monthKeyOffset(-1), monthKeyOffset(0)];
  const residentialCat = ensuredCats.find((c) => c.name === "আবাসিক");
  const foodCat = ensuredCats.find((c) => c.name === "খাবার");
  const feeOps = [];

  for (let i = 0; i < createdStudents.length; i += 1) {
    const student = createdStudents[i];
    for (let m = 0; m < months.length; m += 1) {
      const month = months[m];
      if (residentialCat) {
        feeOps.push({
          type: "set",
          ref: doc(collection(db, "feeRecords")),
          data: {
            organization_id: orgId,
            student_id: student.id,
            category_id: residentialCat.id,
            amount: 1500,
            status: (i + m) % 3 === 0 ? "due" : "paid",
            month,
            recorded_at: now.toISOString(),
          },
        });
      }
      if (foodCat) {
        feeOps.push({
          type: "set",
          ref: doc(collection(db, "feeRecords")),
          data: {
            organization_id: orgId,
            student_id: student.id,
            category_id: foodCat.id,
            amount: 800,
            status: (i + m) % 4 === 0 ? "due" : "paid",
            month,
            recorded_at: now.toISOString(),
          },
        });
      }
    }
  }

  // 4. Create HifzRecords for 10 students
  const hifzOps = [];
  for (let i = 0; i < Math.min(10, createdStudents.length); i += 1) {
    const student = createdStudents[i];
    const paraCount = 2 + (i % 4);
    const usedParas = new Set();
    for (let j = 0; j < paraCount; j += 1) {
      let para = 1 + Math.floor(Math.random() * 15);
      while (usedParas.has(para)) {
        para = 1 + Math.floor(Math.random() * 15);
      }
      usedParas.add(para);
      const entryDate = new Date(now);
      entryDate.setDate(entryDate.getDate() - j * 7 - i);
      hifzOps.push({
        type: "set",
        ref: doc(collection(db, "hifzRecords")),
        data: {
          organization_id: orgId,
          student_id: student.id,
          para_number: para,
          surah_name: DEMO_SURAHS[para - 1] || "",
          status: (i + j) % 3 === 0 ? "needs_revision" : "memorized",
          recorded_at: entryDate.toISOString(),
        },
      });
    }
  }

  await commitOperations(db, [...studentOps, ...feeOps, ...hifzOps]);

  return {
    studentsCount: createdStudents.length,
    categoriesCount: ensuredCats.length,
    feeRecordsCount: feeOps.length,
    hifzRecordsCount: hifzOps.length,
  };
}

// --- AI Arabic Name Settings (No API keys are ever stored in frontend code or Firestore) ---
export async function getAiSettings() {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const { organization } = await requireAdminOrg(db, user.email);
  return {
    provider: organization?.ai_provider === "anthropic" ? "anthropic" : "openai",
    hasOpenaiKey: false,
    hasAnthropicKey: false,
  };
}

export async function saveAiSettings(rawInput) {
  const { db } = ensureFirebase();
  const user = await requireUser();
  const data = z.object({ provider: z.enum(["openai", "anthropic"]) }).parse(unwrap(rawInput));
  const { organization } = await requireAdminOrg(db, user.email);
  await updateDoc(doc(db, "organizations", organization.id), {
    ai_provider: data.provider,
  });
  return {
    provider: data.provider,
    hasOpenaiKey: false,
    hasAnthropicKey: false,
  };
}

export async function testAiConnection() {
  const user = await requireUser();
  if (!user) throw forbiddenError();
  return {
    ok: false,
    message:
      "নিরাপত্তার কারণে AI API Key ব্রাউজারে রাখা হয় না। AI আরবি নাম প্রস্তাব সক্রিয় করতে পরবর্তীতে একটি নিরাপদ Netlify Function বা Firebase Cloud Function যুক্ত করে সেখানে API Key সেট করুন।",
  };
}

export async function suggestArabicName() {
  const user = await requireUser();
  if (!user) throw forbiddenError();
  return {
    suggestion: "",
    status: "empty",
    configured: false,
    message:
      "AI API সার্ভার-সাইডে কনফিগার করা নেই। এখন অনুগ্রহ করে আরবি নামটি নিজে লিখুন। (নিরাপত্তার জন্য API Key ফ্রন্টএন্ডে রাখা হয়নি।)",
  };
}
