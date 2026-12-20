// Lightweight RFC-4180 CSV parser & sample builder for student bulk import.

function splitCsvLine(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseResidentialStatus(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
  return ["true", "1", "yes", "y", "হ্যাঁ", "হ্যা", "আবাসিক", "residential", "resident"].includes(value);
}

export function parseStudentsCsv(text) {
  const raw = String(text ?? "");
  if (raw.includes("\u0000")) {
    return {
      students: [],
      invalidRows: [],
      skipped: 0,
      error: "অবৈধ ফাইল ফরম্যাট। সঠিক UTF-8 CSV ফাইল আপলোড করুন।",
    };
  }

  const cleaned = raw.replace(/^\uFEFF/, "");
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      students: [],
      invalidRows: [],
      skipped: 0,
      error: "ফাইলটি খালি। অনুগ্রহ করে শিক্ষার্থীর তথ্যসহ CSV ফাইল নির্বাচন করুন।",
    };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const nameIdx = headers.indexOf("name");
  const classIdx = headers.indexOf("class_name");
  const phoneIdx = headers.indexOf("parent_phone");
  const statusIdx = headers.indexOf("residential_status");

  if (nameIdx === -1 || classIdx === -1) {
    return {
      students: [],
      invalidRows: [],
      skipped: 0,
      error: "অবৈধ CSV ফরম্যাট। ফাইলে অন্তত name এবং class_name কলাম থাকতে হবে।",
    };
  }

  if (lines.length === 1) {
    return {
      students: [],
      invalidRows: [],
      skipped: 0,
      error: "CSV ফাইলে কোনো শিক্ষার্থীর সারি নেই।",
    };
  }

  const students = [];
  const invalidRows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[nameIdx] ?? "").trim();
    const class_name = (cols[classIdx] ?? "").trim();
    const parent_phone = phoneIdx >= 0 ? (cols[phoneIdx] ?? "").trim() : "";
    const residential_status = statusIdx >= 0 ? parseResidentialStatus(cols[statusIdx]) : false;

    if (!name || !class_name) {
      const reason =
        !name && !class_name
          ? "নাম ও শ্রেণি অনুপস্থিত"
          : !name
            ? "নাম অনুপস্থিত"
            : "শ্রেণি অনুপস্থিত";
      invalidRows.push({
        rowNumber: i + 1,
        name,
        class_name,
        parent_phone,
        residential_status,
        reason,
      });
      continue;
    }

    students.push({
      rowNumber: i + 1,
      name,
      class_name,
      parent_phone,
      residential_status,
    });
  }

  return {
    students,
    invalidRows,
    skipped: invalidRows.length,
    error: "",
  };
}

export const SAMPLE_STUDENTS_CSV =
  "\uFEFFname,class_name,parent_phone,residential_status\n" +
  "আব্দুল্লাহ আল মামুন,হিফজ - ১,01711000001,true\n" +
  "মুহাম্মদ ইউসুফ,কিতাব - ২,01711000002,false\n" +
  "রাশেদুল ইসলাম,নাজেরা,01711000003,আবাসিক\n";
