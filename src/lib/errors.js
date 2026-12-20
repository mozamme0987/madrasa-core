// Maps raw network/HTTP/Firebase/technical errors to clear, friendly Bengali messages.
export function friendlyError(err, fallback = "কিছু একটা সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।") {
  if (!err) return fallback;
  const status = err?.status;
  const code = String(err?.code ?? "");
  const raw = String(typeof err === "string" ? err : err?.message ?? "").trim();

  // Keep already-Bengali messages written specifically for users
  if (raw && /[\u0980-\u09FF]/.test(raw)) {
    return raw;
  }

  // Firebase Auth & Firestore error codes
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "ইমেইল বা পাসওয়ার্ড সঠিক নয়।";
  }
  if (code === "auth/email-already-in-use") {
    return "এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট খোলা আছে। লগইন করুন।";
  }
  if (code === "auth/weak-password") {
    return "পাসওয়ার্ডটি খুবই দুর্বল। কমপক্ষে ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।";
  }
  if (code === "auth/invalid-email") {
    return "সঠিক ইমেইল ঠিকানা লিখুন।";
  }
  if (code === "auth/too-many-requests") {
    return "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Google লগইন বাতিল করা হয়েছে।";
  }
  if (code === "auth/popup-blocked") {
    return "ব্রাউজার পপ-আপ ব্লক করেছে। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।";
  }
  if (code === "auth/cancelled-popup-request") {
    return "আগের Google লগইন পপ-আপ বাতিল করা হয়েছে। আবার চেষ্টা করুন।";
  }
  if (code === "auth/operation-not-allowed") {
    return "Google লগইন বর্তমানে Firebase Console-এ চালু করা নেই।";
  }
  if (code === "auth/configuration-not-found") {
    return "Firebase Authentication এখনো কনফিগার করা হয়নি।";
  }
  if (code === "auth/account-exists-with-different-credential") {
    return "এই ইমেইল দিয়ে অন্য একটি লগইন পদ্ধতি ইতিমধ্যে নিবন্ধিত আছে।";
  }
  if (code === "auth/unauthorized-domain") {
    return "এই ডোমেইনটি Firebase Authentication-এ অনুমোদিত নয়। Authorized domains-এ যোগ করুন।";
  }
  if (code === "permission-denied" || status === 403 || /forbidden/i.test(raw)) {
    return "এই পেজে বা কাজে আপনার অনুমতি নেই।";
  }
  if (code === "unauthenticated" || status === 401 || /unauthorized|jwt|token expired/i.test(raw)) {
    return "আপনার লগইনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।";
  }
  if (status === 429 || /rate limit|too many/i.test(raw)) {
    return "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
  }
  if (code === "not-found" || status === 404 || /not found/i.test(raw)) {
    return "তথ্যটি খুঁজে পাওয়া যায়নি।";
  }
  if (code === "unavailable" || status >= 500 || /internal server|bad gateway|service unavailable/i.test(raw)) {
    return "সার্ভারে সাময়িক সমস্যা হচ্ছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
  }
  if (code === "auth/network-request-failed" || /failed to fetch|network|offline|timeout|econn|abort/i.test(raw)) {
    return "ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।";
  }

  return fallback;
}
