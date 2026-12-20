import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const DEFAULT_CATEGORIES = ["আবাসিক", "খাবার", "দান", "বৃত্তি"];
export const FORBIDDEN_MESSAGE = "এই পেজে আপনার অনুমতি নেই";

const asArray = (result) => (Array.isArray(result) ? result : (result?.items ?? []));

function forbiddenError() {
  return Object.assign(new Error(FORBIDDEN_MESSAGE), { status: 403, code: "FORBIDDEN" });
}

const normalizeEmail = (email) => String(email ?? "").trim().toLowerCase();

async function findMembershipByEmail(serviceRole, email) {
  const raw = String(email ?? "").trim();
  const lower = normalizeEmail(raw);
  if (!lower) return null;

  const lowerMatches = asArray(
    await serviceRole.entities.Memberships.filter({ user_email: lower })
  );
  if (lowerMatches[0]) return lowerMatches[0];

  if (raw !== lower) {
    const rawMatches = asArray(
      await serviceRole.entities.Memberships.filter({ user_email: raw })
    );
    if (rawMatches[0]) return rawMatches[0];
  }
  return null;
}

async function getScopedRecord(entityApi, id, organizationId) {
  let record = null;
  try {
    record = await entityApi.get(id);
  } catch {
    return null;
  }
  if (!record || record.organization_id !== organizationId) {
    return null;
  }
  return record;
}

async function getMemberContext(serviceRole, email) {
  const membership = await findMembershipByEmail(serviceRole, email);
  if (!membership) return { organization: null, role: null, membership: null };

  let organization = null;
  try {
    organization = await serviceRole.entities.Organizations.get(membership.organization_id);
  } catch {
    organization = null;
  }
  return { organization, role: membership.role, membership };
}

async function requireMemberOrg(serviceRole, email) {
  const ctx = await getMemberContext(serviceRole, email);
  if (!ctx.organization || !ctx.membership) {
    throw new Error("প্রথমে আপনার প্রতিষ্ঠান তৈরি করুন।");
  }
  return ctx;
}

async function requireAdminOrg(serviceRole, email) {
  const ctx = await requireMemberOrg(serviceRole, email);
  if (ctx.role !== "admin") {
    throw forbiddenError();
  }
  return ctx;
}

// The signed-in user's madrasa (organization) and their role from Memberships.
export const getMyOrganization = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization, role } = await getMemberContext(serviceRole, context.user.email);
    return { organization, role };
  });

// Loads organization, fee categories, and students for the 3-step onboarding wizard.
export const getOnboardingData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization, role } = await getMemberContext(serviceRole, context.user.email);
    if (!organization) {
      return { organization: null, role: null, categories: [], students: [] };
    }
    if (role !== "admin") {
      throw forbiddenError();
    }
    const [categoriesRes, studentsRes] = await Promise.all([
      serviceRole.entities.FeeCategories.filter({ organization_id: organization.id }, { limit: 100 }),
      serviceRole.entities.Students.filter({ organization_id: organization.id }, { sort: "-created_date", limit: 200 }),
    ]);
    return {
      organization,
      role,
      categories: asArray(categoriesRes),
      students: asArray(studentsRes),
    };
  });

// Registration step two: creates the madrasa, makes the caller its admin,
// seeds the usual fee categories and links the user to the organization.
export const createOrganization = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(2).max(120),
      address: z.string().max(300).optional(),
      phone: z.string().max(40).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const userEmail = normalizeEmail(context.user.email);
    const existing = await findMembershipByEmail(serviceRole, context.user.email);
    if (existing) {
      throw new Error("আপনার একটি প্রতিষ্ঠান ইতিমধ্যে নিবন্ধিত আছে।");
    }

    const now = new Date().toISOString();
    const organization = await serviceRole.entities.Organizations.create({
      name: data.name.trim(),
      address: (data.address || "").trim(),
      phone: (data.phone || "").trim(),
      owner_email: userEmail,
      created_at: now,
    });

    await serviceRole.entities.Memberships.create({
      user_email: userEmail,
      organization_id: organization.id,
      role: "admin",
      created_at: now,
    });

    await serviceRole.entities.FeeCategories.bulkCreate(
      DEFAULT_CATEGORIES.map((name) => ({
        organization_id: organization.id,
        name,
        default_amount: 0,
      }))
    );

    await serviceRole.entities.User.update(context.user.id, {
      organization_id: organization.id,
    });

    return { organization, role: "admin" };
  });

// Admin-only: updates organization details.
export const updateOrganization = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(2).max(120),
      address: z.string().max(300).optional(),
      phone: z.string().max(40).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const updated = await serviceRole.entities.Organizations.update(organization.id, {
      name: data.name.trim(),
      address: (data.address || "").trim(),
      phone: (data.phone || "").trim(),
    });
    return { organization: updated };
  });

// Admin-only: syncs fee categories (update existing, create new, remove deleted).
export const saveFeeCategories = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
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
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const existing = asArray(
      await serviceRole.entities.FeeCategories.filter({ organization_id: organization.id }, { limit: 200 })
    );
    const existingIds = new Set(existing.map((c) => c.id));
    const keepIds = new Set();

    const toCreate = [];
    for (const item of data.categories) {
      const name = item.name.trim();
      const defaultAmount = Number.isFinite(item.default_amount) ? Math.max(0, item.default_amount) : 0;
      if (!name) continue;
      if (item.id && existingIds.has(item.id)) {
        keepIds.add(item.id);
        await serviceRole.entities.FeeCategories.update(item.id, {
          name,
          default_amount: defaultAmount,
        });
      } else {
        toCreate.push({
          organization_id: organization.id,
          name,
          default_amount: defaultAmount,
        });
      }
    }

    if (toCreate.length > 0) {
      await serviceRole.entities.FeeCategories.bulkCreate(toCreate);
    }

    for (const old of existing) {
      if (!keepIds.has(old.id)) {
        await serviceRole.entities.FeeCategories.delete(old.id);
      }
    }

    const refreshed = asArray(
      await serviceRole.entities.FeeCategories.filter({ organization_id: organization.id }, { limit: 200 })
    );
    return { categories: refreshed };
  });

const arabicStatusEnum = z.enum(["empty", "ai_suggested", "verified", "manual"]);

const cleanArabicStatus = (value, status) => {
  if (!String(value ?? "").trim()) return "empty";
  if (["ai_suggested", "verified", "manual"].includes(status)) return status;
  return "manual";
};

// Admin-only: adds one or more students to the caller's organization.
export const addOnboardingStudents = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      students: z
        .array(
          z.object({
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
          })
        )
        .min(1)
        .max(500),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const now = new Date().toISOString();
    const records = data.students.map((s) => {
      const nameAr = (s.name_ar || "").trim();
      const fatherAr = (s.father_name_ar || "").trim();
      const motherAr = (s.mother_name_ar || "").trim();
      return {
        organization_id: organization.id,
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
        created_at: now,
      };
    });

    const created = asArray(await serviceRole.entities.Students.bulkCreate(records));
    return { created, count: created.length || records.length };
  });

// Admin-only: bulk CSV import with per-row validation and partial failure reporting.
export const importStudentsBulk = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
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
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const now = new Date().toISOString();
    const validRecords = [];
    let failed = 0;

    for (const row of data.students) {
      const name = String(row.name ?? "").trim();
      const className = String(row.class_name ?? "").trim();
      if (!name || !className || name.length > 120 || className.length > 80) {
        failed += 1;
        continue;
      }
      validRecords.push({
        organization_id: organization.id,
        name,
        class_name: className,
        parent_phone: String(row.parent_phone ?? "").trim().slice(0, 40),
        residential_status: Boolean(row.residential_status),
        created_at: now,
      });
    }

    let succeeded = 0;
    if (validRecords.length > 0) {
      try {
        const created = asArray(await serviceRole.entities.Students.bulkCreate(validRecords));
        succeeded = created.length || validRecords.length;
        if (succeeded < validRecords.length) {
          failed += validRecords.length - succeeded;
        }
      } catch {
        for (const record of validRecords) {
          try {
            await serviceRole.entities.Students.create(record);
            succeeded += 1;
          } catch {
            failed += 1;
          }
        }
      }
    }

    return { succeeded, failed };
  });

// Dashboard data scoped by Membership organization_id. Fee data returned only for admins.
export const getDashboardData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization, role } = await getMemberContext(serviceRole, context.user.email);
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
    const [studentsResult, allHifzResult] = await Promise.all([
      serviceRole.entities.Students.filter({ organization_id: orgId }, { limit: 1000 }),
      serviceRole.entities.HifzRecords.filter(
        { organization_id: orgId },
        { sort: "-recorded_at", limit: 2000 }
      ),
    ]);

    const students = asArray(studentsResult);
    const names = new Map(students.map((s) => [s.id, s.name]));
    const allHifz = asArray(allHifzResult).sort((a, b) => {
      const da = new Date(a.recorded_at || a.created_date || 0).getTime();
      const db = new Date(b.recorded_at || b.created_date || 0).getTime();
      return db - da;
    });

    // Latest status per student+para to compute true average para completion %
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

    const [monthFeesResult, recentFeesResult, categoriesResult] = await Promise.all([
      serviceRole.entities.FeeRecords.filter(
        { organization_id: orgId, month: data.month },
        { sort: "-created_date", limit: 500 }
      ),
      serviceRole.entities.FeeRecords.filter(
        { organization_id: orgId },
        { sort: "-created_date", limit: 5 }
      ),
      serviceRole.entities.FeeCategories.filter({ organization_id: orgId }, { limit: 100 }),
    ]);

    const categoryNames = new Map(asArray(categoriesResult).map((c) => [c.id, c.name]));
    const monthFees = asArray(monthFeesResult);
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
      recentFees: asArray(recentFeesResult).map((record) => ({
        id: record.id,
        studentName: names.get(record.student_id) || "শিক্ষার্থী",
        categoryName: categoryNames.get(record.category_id) || "ফি",
        amount: record.amount,
        month: record.month,
        status: record.status,
      })),
      recentHifz,
    };
  });

// Read-only for teachers, full access (with add/create via addOnboardingStudents) for admins.
export const listStudents = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization, role } = await getMemberContext(serviceRole, context.user.email);
    if (!organization) return { students: [], role: null };
    const result = await serviceRole.entities.Students.filter(
      { organization_id: organization.id },
      { sort: "-created_date", limit: 1000 }
    );
    return { students: asArray(result), role };
  });

// Admin-only: fetch a single student belonging to the caller's organization.
export const getStudentById = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    let student = null;
    try {
      student = await serviceRole.entities.Students.get(data.id);
    } catch {
      student = null;
    }
    if (!student || student.organization_id !== organization.id) {
      throw new Error("শিক্ষার্থী পাওয়া যায়নি।");
    }
    return { student };
  });

// Admin-only: update a student belonging to the caller's organization.
export const updateStudent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().min(1),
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
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const existing = await getScopedRecord(serviceRole.entities.Students, data.id, organization.id);
    if (!existing) {
      throw forbiddenError();
    }

    const nameAr = (data.name_ar || "").trim();
    const fatherAr = (data.father_name_ar || "").trim();
    const motherAr = (data.mother_name_ar || "").trim();

    const updated = await serviceRole.entities.Students.update(data.id, {
      name: data.name.trim(),
      name_en: (data.name_en || "").trim(),
      name_ar: nameAr,
      name_ar_status: cleanArabicStatus(nameAr, data.name_ar_status),
      father_name_bn: (data.father_name_bn || "").trim(),
      father_name_en: (data.father_name_en || "").trim(),
      father_name_ar: fatherAr,
      father_name_ar_status: cleanArabicStatus(fatherAr, data.father_name_ar_status),
      mother_name_bn: (data.mother_name_bn || "").trim(),
      mother_name_en: (data.mother_name_en || "").trim(),
      mother_name_ar: motherAr,
      mother_name_ar_status: cleanArabicStatus(motherAr, data.mother_name_ar_status),
      dakhila_number: (data.dakhila_number || "").trim(),
      roll_number: (data.roll_number || "").trim(),
      birth_reg_number: (data.birth_reg_number || "").trim(),
      nid_number: (data.nid_number || "").trim(),
      village: (data.village || "").trim(),
      post_office: (data.post_office || "").trim(),
      upazila: (data.upazila || "").trim(),
      district: (data.district || "").trim(),
      division: (data.division || "").trim(),
      monthly_fee: Number.isFinite(Number(data.monthly_fee)) ? Math.max(0, Number(data.monthly_fee)) : 0,
      class_name: data.class_name.trim(),
      parent_phone: (data.parent_phone || "").trim(),
      residential_status: Boolean(data.residential_status),
    });
    return { student: updated };
  });

// Admin-only: delete a student belonging to the caller's organization.
export const deleteStudent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const existing = await getScopedRecord(serviceRole.entities.Students, data.id, organization.id);
    if (!existing) {
      throw forbiddenError();
    }

    // Cascade-delete scoped child records so no orphaned FeeRecords/HifzRecords remain
    const [studentFeesRes, studentHifzRes] = await Promise.all([
      serviceRole.entities.FeeRecords.filter(
        { organization_id: organization.id, student_id: data.id },
        { limit: 2000 }
      ),
      serviceRole.entities.HifzRecords.filter(
        { organization_id: organization.id, student_id: data.id },
        { limit: 2000 }
      ),
    ]);
    for (const fee of asArray(studentFeesRes)) {
      await serviceRole.entities.FeeRecords.delete(fee.id);
    }
    for (const hifz of asArray(studentHifzRes)) {
      await serviceRole.entities.HifzRecords.delete(hifz.id);
    }

    await serviceRole.entities.Students.delete(data.id);
    return { ok: true };
  });

// Allowed for both admin and teacher — scoped strictly by Membership organization_id.
export const listHifzData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization, role } = await getMemberContext(serviceRole, context.user.email);
    if (!organization) return { records: [], students: [], role: null };
    const [hifzResult, studentResult] = await Promise.all([
      serviceRole.entities.HifzRecords.filter(
        { organization_id: organization.id },
        { sort: "-recorded_at", limit: 1000 }
      ),
      serviceRole.entities.Students.filter(
        { organization_id: organization.id },
        { sort: "name", limit: 500 }
      ),
    ]);
    return { records: asArray(hifzResult), students: asArray(studentResult), role };
  });

// Allowed for both admin and teacher: create or edit HifzRecords strictly within caller's organization.
export const saveHifzRecord = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      student_id: z.string().min(1),
      para_number: z.number().int().min(1).max(30),
      surah_name: z.string().max(120).optional(),
      status: z.enum(["memorized", "needs_revision"]),
      recorded_at: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireMemberOrg(serviceRole, context.user.email);

    const student = await serviceRole.entities.Students.get(data.student_id);
    if (!student || student.organization_id !== organization.id) {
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
      const existing = await serviceRole.entities.HifzRecords.get(data.id);
      if (!existing || existing.organization_id !== organization.id) {
        throw forbiddenError();
      }
      const updated = await serviceRole.entities.HifzRecords.update(data.id, payload);
      return { record: updated };
    }

    const created = await serviceRole.entities.HifzRecords.create({
      organization_id: organization.id,
      ...payload,
    });
    return { record: created };
  });

// Allowed for both admin and teacher: delete HifzRecords strictly within caller's organization.
export const deleteHifzRecord = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireMemberOrg(serviceRole, context.user.email);

    const existing = await serviceRole.entities.HifzRecords.get(data.id);
    if (!existing || existing.organization_id !== organization.id) {
      throw forbiddenError();
    }
    await serviceRole.entities.HifzRecords.delete(data.id);
    return { ok: true };
  });

// Admin-only: FeeCategories management with FeeRecords usage counts.
export const listFeeCategoriesWithCounts = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const [categoriesRes, feesRes] = await Promise.all([
      serviceRole.entities.FeeCategories.filter({ organization_id: organization.id }, { limit: 200 }),
      serviceRole.entities.FeeRecords.filter({ organization_id: organization.id }, { limit: 5000 }),
    ]);

    const counts = new Map();
    for (const fee of asArray(feesRes)) {
      if (!fee.category_id) continue;
      counts.set(fee.category_id, (counts.get(fee.category_id) || 0) + 1);
    }

    const categories = asArray(categoriesRes).map((cat) => ({
      ...cat,
      recordCount: counts.get(cat.id) || 0,
      isDefault: DEFAULT_CATEGORIES.includes(String(cat.name || "").trim()),
    }));
    return { categories };
  });

export const upsertFeeCategory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string().min(1).max(80),
      default_amount: z.number().min(0).max(10000000),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const payload = {
      name: data.name.trim(),
      default_amount: Number.isFinite(data.default_amount) ? Math.max(0, data.default_amount) : 0,
    };

    if (data.id) {
      const existing = await serviceRole.entities.FeeCategories.get(data.id);
      if (!existing || existing.organization_id !== organization.id) {
        throw forbiddenError();
      }
      const updated = await serviceRole.entities.FeeCategories.update(data.id, payload);
      return { category: updated };
    }

    const created = await serviceRole.entities.FeeCategories.create({
      organization_id: organization.id,
      ...payload,
    });
    return { category: created };
  });

export const deleteFeeCategory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const existing = await serviceRole.entities.FeeCategories.get(data.id);
    if (!existing || existing.organization_id !== organization.id) {
      throw forbiddenError();
    }

    const relatedFees = asArray(
      await serviceRole.entities.FeeRecords.filter(
        { organization_id: organization.id, category_id: data.id },
        { limit: 5000 }
      )
    );

    const isDefault = DEFAULT_CATEGORIES.includes(String(existing.name || "").trim());
    if (isDefault && relatedFees.length > 0) {
      throw new Error("এই ডিফল্ট বিভাগে ফি রেকর্ড থাকায় এটি মুছে ফেলা যাবে না।");
    }

    for (const fee of relatedFees) {
      await serviceRole.entities.FeeRecords.delete(fee.id);
    }

    await serviceRole.entities.FeeCategories.delete(data.id);
    return { ok: true, deletedFees: relatedFees.length };
  });

// Admin-only: fees listing, creation, and payment status updates.
export const listFeesData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const orgId = organization.id;

    const [feeResult, studentResult, categoryResult] = await Promise.all([
      serviceRole.entities.FeeRecords.filter(
        { organization_id: orgId, month: data.month },
        { sort: "-created_date", limit: 500 }
      ),
      serviceRole.entities.Students.filter({ organization_id: orgId }, { sort: "name", limit: 1000 }),
      serviceRole.entities.FeeCategories.filter({ organization_id: orgId }, { limit: 100 }),
    ]);

    return {
      records: asArray(feeResult),
      students: asArray(studentResult),
      categories: asArray(categoryResult),
    };
  });

export const createFeeRecord = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      student_id: z.string().min(1),
      category_id: z.string().min(1),
      amount: z.number().min(0).max(10000000),
      status: z.enum(["paid", "due"]),
      month: z.string().regex(/^\d{4}-\d{2}$/),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const [student, category] = await Promise.all([
      serviceRole.entities.Students.get(data.student_id),
      serviceRole.entities.FeeCategories.get(data.category_id),
    ]);
    if (
      !student ||
      student.organization_id !== organization.id ||
      !category ||
      category.organization_id !== organization.id
    ) {
      throw forbiddenError();
    }

    const created = await serviceRole.entities.FeeRecords.create({
      organization_id: organization.id,
      student_id: data.student_id,
      category_id: data.category_id,
      amount: data.amount,
      status: data.status,
      month: data.month,
      recorded_at: new Date().toISOString(),
    });
    return { record: created };
  });

export const markFeePaid = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const existing = await serviceRole.entities.FeeRecords.get(data.id);
    if (!existing || existing.organization_id !== organization.id) {
      throw forbiddenError();
    }
    const updated = await serviceRole.entities.FeeRecords.update(data.id, { status: "paid" });
    return { record: updated };
  });

// Admin-only: toggle a single student+category+month fee record between paid/due.
// Creates a new record using the category's default_amount if none exists yet.
export const toggleFeeStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      student_id: z.string().min(1),
      category_id: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      status: z.enum(["paid", "due"]),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const [student, category, existingRes] = await Promise.all([
      serviceRole.entities.Students.get(data.student_id),
      serviceRole.entities.FeeCategories.get(data.category_id),
      serviceRole.entities.FeeRecords.filter(
        {
          organization_id: organization.id,
          student_id: data.student_id,
          category_id: data.category_id,
          month: data.month,
        },
        { limit: 10 }
      ),
    ]);

    if (
      !student ||
      student.organization_id !== organization.id ||
      !category ||
      category.organization_id !== organization.id
    ) {
      throw forbiddenError();
    }

    const existing = asArray(existingRes)[0];
    if (existing) {
      const updated = await serviceRole.entities.FeeRecords.update(existing.id, {
        status: data.status,
        recorded_at: new Date().toISOString(),
      });
      return { record: updated };
    }

    const created = await serviceRole.entities.FeeRecords.create({
      organization_id: organization.id,
      student_id: data.student_id,
      category_id: data.category_id,
      amount: Number(category.default_amount || 0),
      status: data.status,
      month: data.month,
      recorded_at: new Date().toISOString(),
    });
    return { record: created };
  });

// Admin-only: mark every student in the organization as "paid" for one category+month.
export const bulkMarkCategoryPaid = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      category_id: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}$/),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const [category, studentsRes, existingRes] = await Promise.all([
      serviceRole.entities.FeeCategories.get(data.category_id),
      serviceRole.entities.Students.filter({ organization_id: organization.id }, { limit: 1000 }),
      serviceRole.entities.FeeRecords.filter(
        {
          organization_id: organization.id,
          category_id: data.category_id,
          month: data.month,
        },
        { limit: 2000 }
      ),
    ]);

    if (!category || category.organization_id !== organization.id) {
      throw forbiddenError();
    }

    const students = asArray(studentsRes);
    const existingByStudent = new Map();
    for (const rec of asArray(existingRes)) {
      if (!existingByStudent.has(rec.student_id)) {
        existingByStudent.set(rec.student_id, rec);
      }
    }

    const now = new Date().toISOString();
    const defaultAmount = Number(category.default_amount || 0);
    const toCreate = [];
    let updatedCount = 0;

    for (const student of students) {
      const existing = existingByStudent.get(student.id);
      if (existing) {
        if (existing.status !== "paid") {
          await serviceRole.entities.FeeRecords.update(existing.id, {
            status: "paid",
            recorded_at: now,
          });
          updatedCount += 1;
        }
      } else {
        toCreate.push({
          organization_id: organization.id,
          student_id: student.id,
          category_id: data.category_id,
          amount: defaultAmount,
          status: "paid",
          month: data.month,
          recorded_at: now,
        });
      }
    }

    let createdCount = 0;
    if (toCreate.length > 0) {
      const created = asArray(await serviceRole.entities.FeeRecords.bulkCreate(toCreate));
      createdCount = created.length || toCreate.length;
    }

    return { updatedCount, createdCount };
  });

// Admin-only: monthly reports summary & history.
export const getReportsData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const orgId = organization.id;

    const [studentsRes, categoriesRes, feesRes, hifzRes, reportsRes] = await Promise.all([
      serviceRole.entities.Students.filter({ organization_id: orgId }, { limit: 1000 }),
      serviceRole.entities.FeeCategories.filter({ organization_id: orgId }, { limit: 200 }),
      serviceRole.entities.FeeRecords.filter({ organization_id: orgId, month: data.month }, { limit: 2000 }),
      serviceRole.entities.HifzRecords.filter({ organization_id: orgId }, { limit: 2000 }),
      serviceRole.entities.Reports.filter({ organization_id: orgId }, { sort: "-created_date", limit: 100 }),
    ]);

    const students = asArray(studentsRes);
    const categories = asArray(categoriesRes);
    const fees = asArray(feesRes);
    const hifz = asArray(hifzRes);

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

    // Group fees and hifz records by student for monthly PDF report generation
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

      const sHifz = (hifzByStudent.get(student.id) || []).sort((a, b) => {
        const da = new Date(a.recorded_at || a.created_date || 0).getTime();
        const db = new Date(b.recorded_at || b.created_date || 0).getTime();
        return db - da;
      });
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
      reports: asArray(reportsRes),
    };
  });

// Admin-only: upload a generated Bengali PDF report to Base44 storage and save Reports record with file_url.
export const uploadAndSaveReport = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      fileName: z.string().min(1).max(160),
      pdfBase64: z.string().min(10).max(18000000),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const safeName = data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const binary = atob(data.pdfBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    const file = new File([bytes], safeName, { type: "application/pdf" });
    const uploadResult = await serviceRole.integrations.Core.UploadFile({ file });
    const fileUrl = uploadResult?.file_url || "";
    if (!fileUrl) {
      throw new Error("PDF ফাইল আপলোড করা যায়নি।");
    }

    const created = await serviceRole.entities.Reports.create({
      organization_id: organization.id,
      month: data.month,
      file_url: fileUrl,
      generated_at: new Date().toISOString(),
    });
    return { report: created, file_url: fileUrl };
  });

export const createReportRecord = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const created = await serviceRole.entities.Reports.create({
      organization_id: organization.id,
      month: data.month,
      generated_at: new Date().toISOString(),
    });
    return { report: created };
  });

// Admin-only: settings & team member role management.
export const getSettingsData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const [categoriesRes, membersRes] = await Promise.all([
      serviceRole.entities.FeeCategories.filter({ organization_id: organization.id }, { limit: 100 }),
      serviceRole.entities.Memberships.filter({ organization_id: organization.id }, { limit: 200 }),
    ]);
    return {
      organization,
      categories: asArray(categoriesRes),
      members: asArray(membersRes),
      currentUserEmail: context.user.email,
    };
  });

export const saveMemberRole = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      user_email: z.string().email(),
      role: z.enum(["admin", "teacher"]),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const targetEmail = data.user_email.trim().toLowerCase();

    if (targetEmail === context.user.email.toLowerCase() && data.role !== "admin") {
      throw new Error("নিজের অ্যাডমিন রোল পরিবর্তন করা যাবে না।");
    }

    const existing = await findMembershipByEmail(serviceRole, targetEmail);

    if (existing) {
      if (existing.organization_id !== organization.id) {
        throw new Error("এই ইমেইলটি ইতিমধ্যে অন্য একটি প্রতিষ্ঠানের সাথে যুক্ত।");
      }
      const updated = await serviceRole.entities.Memberships.update(existing.id, {
        role: data.role,
      });
      return { member: updated };
    }

    const created = await serviceRole.entities.Memberships.create({
      user_email: targetEmail,
      organization_id: organization.id,
      role: data.role,
      created_at: new Date().toISOString(),
    });

    // Keep User.organization_id in sync if account already exists
    try {
      const users = asArray(await serviceRole.entities.User.filter({ email: targetEmail }));
      if (users[0]?.id) {
        await serviceRole.entities.User.update(users[0].id, {
          organization_id: organization.id,
        });
      }
    } catch {
      // User may not have registered yet
    }

    return { member: created };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);

    const existing = await getScopedRecord(serviceRole.entities.Memberships, data.id, organization.id);
    if (!existing) {
      throw forbiddenError();
    }
    if (normalizeEmail(existing.user_email) === normalizeEmail(context.user.email)) {
      throw new Error("নিজের অ্যাকাউন্ট মুছে ফেলা যাবে না।");
    }
    await serviceRole.entities.Memberships.delete(data.id);

    // Clear stale organization_id on the removed user account if present
    try {
      const removedEmail = normalizeEmail(existing.user_email);
      const users = asArray(await serviceRole.entities.User.filter({ email: removedEmail }));
      if (users[0]?.id) {
        await serviceRole.entities.User.update(users[0].id, { organization_id: "" });
      }
    } catch {
      // Safe to ignore if user account does not exist yet
    }

    return { ok: true };
  });

// Admin-only: exports all organization data for CSV downloads & JSON backup.
export const exportOrganizationData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const orgId = organization.id;

    const [membersRes, categoriesRes, studentsRes, feeRecordsRes, hifzRecordsRes, reportsRes] =
      await Promise.all([
        serviceRole.entities.Memberships.filter({ organization_id: orgId }, { limit: 500 }),
        serviceRole.entities.FeeCategories.filter({ organization_id: orgId }, { limit: 500 }),
        serviceRole.entities.Students.filter({ organization_id: orgId }, { limit: 5000 }),
        serviceRole.entities.FeeRecords.filter({ organization_id: orgId }, { limit: 10000 }),
        serviceRole.entities.HifzRecords.filter({ organization_id: orgId }, { limit: 10000 }),
        serviceRole.entities.Reports.filter({ organization_id: orgId }, { limit: 500 }),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      organization,
      memberships: asArray(membersRes),
      feeCategories: asArray(categoriesRes),
      students: asArray(studentsRes),
      feeRecords: asArray(feeRecordsRes),
      hifzRecords: asArray(hifzRecordsRes),
      reports: asArray(reportsRes),
    };
  });

// Onboarding tour completion flag stored on the User record.
export const getTourStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const completed = Boolean(
      context.user?.onboarding_tour_completed ?? context.user?.data?.onboarding_tour_completed
    );
    return { completed };
  });

export const completeOnboardingTour = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    try {
      await serviceRole.entities.User.update(context.user.id, {
        onboarding_tour_completed: true,
      });
    } catch {
      // Safe no-op if schema field is syncing
    }
    return { ok: true };
  });

const DEMO_CATEGORIES = [
  { name: "আবাসিক", default_amount: 1500 },
  { name: "খাবার", default_amount: 800 },
  { name: "দান", default_amount: 0 },
  { name: "বৃত্তি", default_amount: 0 },
];

const DEMO_STUDENTS = [
  { name: "আব্দুল্লাহ আল মামুন", class_name: "হিফজ ১", phone: "01711203001", residential: true },
  { name: "মুহাম্মদ ইউসুফ", class_name: "হিফজ ১", phone: "01711203002", residential: false },
  { name: "রাশেদুল ইসলাম", class_name: "হিফজ ১", phone: "01711203003", residential: true },
  { name: "তাওহীদুল ইসলাম", class_name: "হিফজ ১", phone: "01711203004", residential: false },
  { name: "সাদমান সাকিব", class_name: "হিফজ ১", phone: "01711203005", residential: true },
  { name: "মোস্তাফিজুর রহমান", class_name: "হিফজ ২", phone: "01812203006", residential: false },
  { name: "জুবায়ের আহমেদ", class_name: "হিফজ ২", phone: "01812203007", residential: true },
  { name: "নাঈমুর রহমান", class_name: "হিফজ ২", phone: "01812203008", residential: false },
  { name: "মাহমুদুল হাসান", class_name: "হিফজ ২", phone: "01812203009", residential: true },
  { name: "তানভীর হোসেন", class_name: "হিফজ ২", phone: "01812203010", residential: false },
  { name: "আরিফুল ইসলাম", class_name: "হিফজ ৩", phone: "01913203011", residential: true },
  { name: "হাবিবুর রহমান", class_name: "হিফজ ৩", phone: "01913203012", residential: false },
  { name: "আশরাফুল আলম", class_name: "হিফজ ৩", phone: "01913203013", residential: true },
  { name: "শহিদুল ইসলাম", class_name: "হিফজ ৩", phone: "01913203014", residential: false },
  { name: "ইমরান হোসেন", class_name: "হিফজ ৩", phone: "01913203015", residential: true },
  { name: "ফাহিম আহমেদ", class_name: "হিফজ ৪", phone: "01614203016", residential: false },
  { name: "সাজিদুর রহমান", class_name: "হিফজ ৪", phone: "01614203017", residential: true },
  { name: "আনাস বিন মালিক", class_name: "হিফজ ৪", phone: "01614203018", residential: false },
  { name: "সালমান ফারসি", class_name: "হিফজ ৪", phone: "01614203019", residential: true },
  { name: "ওমর ফারুক", class_name: "হিফজ ৪", phone: "01614203020", residential: false },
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
export const seedDemoData = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ renameToDemo: z.boolean().optional() }).optional())
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const orgId = organization.id;
    const now = new Date();

    if (data?.renameToDemo) {
      await serviceRole.entities.Organizations.update(orgId, {
        name: "ডেমো মাদ্রাসা",
      });
    }

    // 1. Ensure 4 demo FeeCategories with specified default amounts
    const existingCats = asArray(
      await serviceRole.entities.FeeCategories.filter({ organization_id: orgId }, { limit: 200 })
    );
    const catByName = new Map(existingCats.map((c) => [String(c.name || "").trim(), c]));
    const ensuredCats = [];
    for (const def of DEMO_CATEGORIES) {
      const existing = catByName.get(def.name);
      if (existing) {
        const updated = await serviceRole.entities.FeeCategories.update(existing.id, {
          default_amount: def.default_amount,
        });
        ensuredCats.push(updated || { ...existing, default_amount: def.default_amount });
      } else {
        const created = await serviceRole.entities.FeeCategories.create({
          organization_id: orgId,
          name: def.name,
          default_amount: def.default_amount,
        });
        ensuredCats.push(created);
      }
    }

    // 2. Create 20 Bengali demo Students (50% residential, classes হিফজ ১-৪)
    const createdStudents = asArray(
      await serviceRole.entities.Students.bulkCreate(
        DEMO_STUDENTS.map((s) => ({
          organization_id: orgId,
          name: s.name,
          class_name: s.class_name,
          parent_phone: s.phone,
          residential_status: s.residential,
          created_at: now.toISOString(),
        }))
      )
    );

    // 3. Create FeeRecords for last 2 months (previous + current), mix of paid and due
    const months = [monthKeyOffset(-1), monthKeyOffset(0)];
    const feeRows = [];
    const residentialCat = ensuredCats.find((c) => c.name === "আবাসিক");
    const foodCat = ensuredCats.find((c) => c.name === "খাবার");

    for (let i = 0; i < createdStudents.length; i += 1) {
      const student = createdStudents[i];
      for (let m = 0; m < months.length; m += 1) {
        const month = months[m];
        if (residentialCat) {
          feeRows.push({
            organization_id: orgId,
            student_id: student.id,
            category_id: residentialCat.id,
            amount: 1500,
            status: (i + m) % 3 === 0 ? "due" : "paid",
            month,
            recorded_at: now.toISOString(),
          });
        }
        if (foodCat) {
          feeRows.push({
            organization_id: orgId,
            student_id: student.id,
            category_id: foodCat.id,
            amount: 800,
            status: (i + m) % 4 === 0 ? "due" : "paid",
            month,
            recorded_at: now.toISOString(),
          });
        }
      }
    }

    if (feeRows.length > 0) {
      await serviceRole.entities.FeeRecords.bulkCreate(feeRows);
    }

    // 4. Create HifzRecords for 10 students (random paras 1-15)
    const hifzRows = [];
    for (let i = 0; i < Math.min(10, createdStudents.length); i += 1) {
      const student = createdStudents[i];
      const paraCount = 2 + (i % 4); // 2 to 5 entries each
      const usedParas = new Set();
      for (let j = 0; j < paraCount; j += 1) {
        let para = 1 + Math.floor(Math.random() * 15);
        while (usedParas.has(para)) {
          para = 1 + Math.floor(Math.random() * 15);
        }
        usedParas.add(para);
        const entryDate = new Date(now);
        entryDate.setDate(entryDate.getDate() - j * 7 - i);
        hifzRows.push({
          organization_id: orgId,
          student_id: student.id,
          para_number: para,
          surah_name: DEMO_SURAHS[para - 1] || "",
          status: (i + j) % 3 === 0 ? "needs_revision" : "memorized",
          recorded_at: entryDate.toISOString(),
        });
      }
    }

    if (hifzRows.length > 0) {
      await serviceRole.entities.HifzRecords.bulkCreate(hifzRows);
    }

    return {
      studentsCount: createdStudents.length,
      categoriesCount: ensuredCats.length,
      feeRecordsCount: feeRows.length,
      hifzRecordsCount: hifzRows.length,
    };
  });

// --- AI Arabic Name Suggestion & Base44 Secrets Connection ---
const ARABIC_SYSTEM_INSTRUCTION =
  "শিক্ষার্থীর নামের সঠিক আরবি বানান দাও। যদি নিশ্চিত না হও, খালি রাখো বা শুধু জানাও যে নিশ্চিত নয়। কেবল এই JSON ফরম্যাটে উত্তর দাও: {\"arabic\": \"...\", \"uncertain\": false, \"note\": \"\"}। নিশ্চিত না হলে arabic খালি স্ট্রিং \"\" এবং uncertain true দাও।";

function getServerAiKey(provider) {
  const env = typeof process !== "undefined" ? process.env : {};
  if (provider === "anthropic") {
    return String(env?.ANTHROPIC_API_KEY || env?.AI_API_KEY || "").trim();
  }
  return String(env?.OPENAI_API_KEY || env?.AI_API_KEY || "").trim();
}

function getActiveAiProvider(organization) {
  return organization?.ai_provider === "anthropic" ? "anthropic" : "openai";
}

async function callAiProvider({ provider, apiKey, systemPrompt, userPrompt, maxTokens = 200 }) {
  if (provider === "anthropic") {
    const model =
      (typeof process !== "undefined" && process.env?.ANTHROPIC_MODEL) ||
      "claude-3-5-haiku-latest";
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature: 0.1,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });
    if (!response.ok) {
      throw new Error(`Anthropic API error (${response.status})`);
    }
    const json = await response.json();
    const block = Array.isArray(json?.content)
      ? json.content.find((b) => b.type === "text")
      : null;
    return String(block?.text || "").trim();
  }

  const model =
    (typeof process !== "undefined" && process.env?.OPENAI_MODEL) || "gpt-4o-mini";
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.1,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`OpenAI API error (${response.status})`);
  }
  const json = await response.json();
  return String(json?.choices?.[0]?.message?.content || "").trim();
}

function parseArabicJsonResponse(rawText) {
  const cleaned = String(rawText || "").trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      const arabic = String(parsed?.arabic || "").trim();
      const uncertain = Boolean(parsed?.uncertain) || !arabic;
      return { arabic, uncertain, note: String(parsed?.note || "").trim() };
    } catch {
      // Fallback below
    }
  }
  // If AI replied without JSON, only accept clean Arabic characters
  if (/[\u0600-\u06FF]/.test(cleaned) && cleaned.length <= 120) {
    return { arabic: cleaned.replace(/["'`]/g, "").trim(), uncertain: false, note: "" };
  }
  return { arabic: "", uncertain: true, note: "নিশ্চিত হওয়া যায়নি।" };
}

// Admin-only: never exposes any secret key value — only boolean flags.
export const getAiSettings = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const provider = getActiveAiProvider(organization);
    return {
      provider,
      hasOpenaiKey: Boolean(getServerAiKey("openai")),
      hasAnthropicKey: Boolean(getServerAiKey("anthropic")),
    };
  });

// Admin-only: saves the organization's preferred AI provider (non-secret metadata).
export const saveAiSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ provider: z.enum(["openai", "anthropic"]) }))
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    await serviceRole.entities.Organizations.update(organization.id, {
      ai_provider: data.provider,
    });
    return {
      provider: data.provider,
      hasOpenaiKey: Boolean(getServerAiKey("openai")),
      hasAnthropicKey: Boolean(getServerAiKey("anthropic")),
    };
  });

// Admin-only: tests AI API connectivity server-side using Base44 Secret or a one-time key (never stored).
export const testAiConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      provider: z.enum(["openai", "anthropic"]),
      apiKey: z.string().max(300).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    await requireAdminOrg(serviceRole, context.user.email);

    const apiKey = (data.apiKey || "").trim() || getServerAiKey(data.provider);
    if (!apiKey) {
      return {
        ok: false,
        message:
          data.provider === "anthropic"
            ? "Anthropic API Key পাওয়া যায়নি। Base44 Secrets-এ ANTHROPIC_API_KEY সেট করুন অথবা পরীক্ষার জন্য উপরে Key লিখুন।"
            : "OpenAI API Key পাওয়া যায়নি। Base44 Secrets-এ OPENAI_API_KEY সেট করুন অথবা পরীক্ষার জন্য উপরে Key লিখুন।",
      };
    }

    try {
      const reply = await callAiProvider({
        provider: data.provider,
        apiKey,
        systemPrompt: ARABIC_SYSTEM_INSTRUCTION,
        userPrompt: "বাংলা নাম: আব্দুল্লাহ, ইংরেজি নাম: Abdullah",
        maxTokens: 120,
      });
      const parsed = parseArabicJsonResponse(reply);
      return {
        ok: true,
        message: parsed.arabic
          ? `সংযোগ সফল! নমুনা প্রস্তাব: ${parsed.arabic}`
          : "AI সংযোগ সফল হয়েছে।",
      };
    } catch {
      return {
        ok: false,
        message: "AI সার্ভিসের সাথে সংযোগ করা যায়নি। API Key ও প্রোভাইডার যাচাই করে আবার চেষ্টা করুন।",
      };
    }
  });

// Admin-only: suggests an Arabic spelling from Bengali + English names using Base44 Secrets.
export const suggestArabicName = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name_bn: z.string().min(1).max(120),
      name_en: z.string().min(1).max(120),
      roleLabel: z.string().max(60).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const serviceRole = context.getBase44().asServiceRole;
    const { organization } = await requireAdminOrg(serviceRole, context.user.email);
    const provider = getActiveAiProvider(organization);
    const apiKey = getServerAiKey(provider);

    if (!apiKey) {
      return {
        suggestion: "",
        status: "empty",
        configured: false,
        message:
          "AI API কনফিগার করা নেই। সেটিংস → API সংযোগ থেকে Base44 Secrets-এ API Key সেট করুন, অথবা নিজে আরবি নাম লিখুন।",
      };
    }

    try {
      const raw = await callAiProvider({
        provider,
        apiKey,
        systemPrompt: ARABIC_SYSTEM_INSTRUCTION,
        userPrompt: `ব্যক্তি: ${data.roleLabel || "শিক্ষার্থী"}\nবাংলা নাম: ${data.name_bn}\nইংরেজি নাম: ${data.name_en}`,
        maxTokens: 180,
      });
      const parsed = parseArabicJsonResponse(raw);
      if (parsed.uncertain || !parsed.arabic) {
        return {
          suggestion: "",
          status: "empty",
          configured: true,
          message: parsed.note || "AI এই নামের আরবি বানান সম্পর্কে নিশ্চিত নয়। অনুগ্রহ করে নিজে লিখুন।",
        };
      }
      return {
        suggestion: parsed.arabic,
        status: "ai_suggested",
        configured: true,
        note: parsed.note || "AI প্রস্তাবটি যাচাই করুন। ঠিক থাকলে 'ঠিক আছে' চাপুন অথবা নিজে সংশোধন করুন।",
      };
    } catch {
      return {
        suggestion: "",
        status: "empty",
        configured: true,
        message: "AI প্রস্তাব আনা যায়নি। অনুগ্রহ করে নিজে আরবি নাম লিখুন।",
      };
    }
  });
