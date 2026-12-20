// Maps raw network/HTTP/technical errors to clear, friendly Bengali messages.
export function friendlyError(err, fallback = "কিছু একটা সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।") {
  if (!err) return fallback;
  const status = err?.status;
  const raw = String(typeof err === "string" ? err : err?.message ?? "").trim();

  // Keep already-Bengali messages written specifically for users
  if (raw && /[\u0980-\u09FF]/.test(raw)) {
    return raw;
  }

  if (status === 401 || /unauthorized|jwt|token expired/i.test(raw)) {
    return "আপনার লগইনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।";
  }
  if (status === 403 || /forbidden/i.test(raw)) {
    return "এই পেজে বা কাজে আপনার অনুমতি নেই।";
  }
  if (status === 429 || /rate limit|too many/i.test(raw)) {
    return "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
  }
  if (status === 404 || /not found/i.test(raw)) {
    return "তথ্যটি খুঁজে পাওয়া যায়নি।";
  }
  if (status >= 500 || /internal server|bad gateway|service unavailable/i.test(raw)) {
    return "সার্ভারে সাময়িক সমস্যা হচ্ছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
  }
  if (/failed to fetch|network|offline|timeout|econn|abort/i.test(raw)) {
    return "ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।";
  }

  return fallback;
}
