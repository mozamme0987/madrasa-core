const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export const BN_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

const BN_DAYS = [
  "রবিবার",
  "সোমবার",
  "মঙ্গলবার",
  "বুধবার",
  "বৃহস্পতিবার",
  "শুক্রবার",
  "শনিবার",
];

export function bn(value) {
  return String(value ?? "").replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export function bnNumber(value) {
  return bn(Number(value || 0).toLocaleString("en-US"));
}

export function bnCurrency(value) {
  return `৳ ${bnNumber(value)}`;
}

export function bnMonth(ym) {
  if (!ym) return "";
  const [year, month] = String(ym).split("-");
  const name = BN_MONTHS[Number(month) - 1] ?? "";
  return `${name} ${bn(year)}`;
}

export function bnDate(date = new Date()) {
  return `${BN_DAYS[date.getDay()]}, ${bn(date.getDate())} ${BN_MONTHS[date.getMonth()]} ${bn(
    date.getFullYear()
  )}`;
}

export function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function monthOptions(count = 6) {
  const options = [];
  const now = new Date();
  for (let i = 0; i < count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    options.push({ value, label: bnMonth(value) });
  }
  return options;
}