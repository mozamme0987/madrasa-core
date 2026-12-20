import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { bn, bnCurrency, bnMonth } from "@/lib/bn";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildStudentPageHtml(organizationName, month, studentReport) {
  const feeRowsHtml =
    studentReport.fees.length === 0
      ? `<tr>
          <td colspan="3" style="padding:14px;text-align:center;color:#64748b;font-size:13px;">
            এই মাসে কোনো ফি রেকর্ড নেই
          </td>
        </tr>`
      : studentReport.fees
          .map((fee) => {
            const isPaid = fee.status === "paid";
            const badgeBg = isPaid ? "#dcfce7" : "#fee2e2";
            const badgeColor = isPaid ? "#15803d" : "#b91c1c";
            const label = isPaid ? "পরিশোধিত" : "বাকি";
            return `<tr>
              <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f2e26;">${escapeHtml(fee.categoryName)}</td>
              <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;text-align:right;font-weight:600;color:#0f2e26;">${escapeHtml(bnCurrency(fee.amount))}</td>
              <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:center;">
                <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:600;">${label}</span>
              </td>
            </tr>`;
          })
          .join("");

  const hifzStatusText =
    studentReport.hifz.totalMemorized >= 30
      ? "হাফেজ সম্পন্ন"
      : studentReport.hifz.needsRevision > 0
        ? "রিভিশন প্রয়োজন"
        : studentReport.hifz.totalMemorized > 0
          ? "চলমান"
          : "শুরু হয়নি";

  const generatedDate = new Date().toLocaleDateString("bn-BD", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return `
    <div style="width:794px;min-height:1123px;box-sizing:border-box;background:#ffffff;color:#0f2e26;font-family:'Hind Siliguri',sans-serif;padding:44px 48px;display:flex;flex-direction:column;justify-content:space-between;">
      <div>
        <!-- Header -->
        <div style="border-bottom:3px solid #165f50;padding-bottom:18px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
          <div>
            <div style="font-family:'Tiro Bangla','Hind Siliguri',serif;font-size:26px;font-weight:700;color:#165f50;line-height:1.25;">
              ${escapeHtml(organizationName || "মাদরাসা")}
            </div>
            <div style="margin-top:4px;font-size:13px;color:#4f6b64;">
              মাসিক শিক্ষার্থী অগ্রগতি ও ফি রিপোর্ট
            </div>
          </div>
          <div style="text-align:right;background:#f0f7f5;border:1px solid #cce3dc;border-radius:12px;padding:10px 14px;">
            <div style="font-size:11px;color:#4f6b64;">রিপোর্টের মাস</div>
            <div style="font-size:15px;font-weight:700;color:#165f50;">${escapeHtml(bnMonth(month))}</div>
            <div style="font-size:11px;color:#64748b;">(${escapeHtml(month)})</div>
          </div>
        </div>

        <!-- Student Info -->
        <div style="background:#f8fbfa;border:1px solid #dceae5;border-radius:14px;padding:16px 20px;margin-bottom:24px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <div style="font-size:11px;color:#64748b;">শিক্ষার্থীর নাম</div>
            <div style="font-size:17px;font-weight:700;color:#0f2e26;margin-top:2px;">${escapeHtml(studentReport.name)}</div>
          </div>
          <div>
            <div style="font-size:11px;color:#64748b;">শ্রেণি / বিভাগ</div>
            <div style="font-size:15px;font-weight:600;color:#0f2e26;margin-top:2px;">${escapeHtml(studentReport.class_name || "—")}</div>
          </div>
          <div>
            <div style="font-size:11px;color:#64748b;">অভিভাবকের ফোন</div>
            <div style="font-size:13px;color:#0f2e26;margin-top:2px;">${escapeHtml(studentReport.parent_phone || "উল্লেখ নেই")}</div>
          </div>
          <div>
            <div style="font-size:11px;color:#64748b;">আবাসিক অবস্থা</div>
            <div style="font-size:13px;color:#0f2e26;margin-top:2px;">${studentReport.residential_status ? "আবাসিক" : "অনাবাসিক"}</div>
          </div>
        </div>

        <!-- Fee Summary -->
        <div style="margin-bottom:26px;">
          <div style="font-family:'Tiro Bangla','Hind Siliguri',serif;font-size:18px;font-weight:700;color:#165f50;margin-bottom:10px;">
            ফি সারসংক্ষেপ
          </div>
          <table style="width:100%;border-collapse:collapse;border:1px solid #dceae5;border-radius:12px;overflow:hidden;">
            <thead>
              <tr style="background:#165f50;color:#ffffff;">
                <th style="padding:10px 14px;text-align:left;font-size:12px;font-weight:600;">বিভাগ</th>
                <th style="padding:10px 14px;text-align:right;font-size:12px;font-weight:600;">পরিমাণ</th>
                <th style="padding:10px 14px;text-align:center;font-size:12px;font-weight:600;">অবস্থা</th>
              </tr>
            </thead>
            <tbody>
              ${feeRowsHtml}
            </tbody>
          </table>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:12px;">
            <div style="background:#f8fbfa;border:1px solid #dceae5;border-radius:10px;padding:10px 14px;">
              <div style="font-size:11px;color:#64748b;">মোট নির্ধারিত</div>
              <div style="font-size:15px;font-weight:700;color:#0f2e26;">${escapeHtml(bnCurrency(studentReport.feeTotals.total))}</div>
            </div>
            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 14px;">
              <div style="font-size:11px;color:#15803d;">মোট পরিশোধিত</div>
              <div style="font-size:15px;font-weight:700;color:#15803d;">${escapeHtml(bnCurrency(studentReport.feeTotals.paid))}</div>
            </div>
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:10px 14px;">
              <div style="font-size:11px;color:#b91c1c;">মোট বাকি</div>
              <div style="font-size:15px;font-weight:700;color:#b91c1c;">${escapeHtml(bnCurrency(studentReport.feeTotals.due))}</div>
            </div>
          </div>
        </div>

        <!-- Hifz Summary -->
        <div style="margin-bottom:24px;">
          <div style="font-family:'Tiro Bangla','Hind Siliguri',serif;font-size:18px;font-weight:700;color:#165f50;margin-bottom:10px;">
            হিফজ অগ্রগতি সারসংক্ষেপ
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
            <div style="background:#f0f7f5;border:1px solid #cce3dc;border-radius:12px;padding:14px;">
              <div style="font-size:11px;color:#4f6b64;">এ মাসে মুখস্থ</div>
              <div style="font-size:20px;font-weight:700;color:#165f50;margin-top:4px;">${escapeHtml(bn(studentReport.hifz.memorizedThisMonth))} প্যারা</div>
            </div>
            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:14px;">
              <div style="font-size:11px;color:#15803d;">মোট মুখস্থ</div>
              <div style="font-size:20px;font-weight:700;color:#15803d;margin-top:4px;">${escapeHtml(bn(studentReport.hifz.totalMemorized))} / ৩০ প্যারা</div>
            </div>
            <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:14px;">
              <div style="font-size:11px;color:#b45309;">সার্বিক অবস্থা</div>
              <div style="font-size:15px;font-weight:700;color:#b45309;margin-top:6px;">${escapeHtml(hifzStatusText)}</div>
              <div style="font-size:11px;color:#92400e;margin-top:2px;">রিভিশন প্রয়োজন: ${escapeHtml(bn(studentReport.hifz.needsRevision))}টি</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div style="border-top:1px solid #dceae5;padding-top:14px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#64748b;">
        <span>এই রিপোর্টটি MadrasaCore দ্বারা তৈরি</span>
        <span>তৈরির তারিখ: ${escapeHtml(generatedDate)}</span>
      </div>
    </div>
  `;
}

export async function generateMonthlyReportPdf({ organizationName, month, studentReports, fileName }) {
  if (!studentReports || studentReports.length === 0) {
    throw new Error("রিপোর্ট তৈরির জন্য কোনো শিক্ষার্থী নির্বাচন করা হয়নি।");
  }

  // Ensure Bengali web fonts are loaded before rasterizing
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-9999px";
  host.style.top = "0";
  host.style.zIndex = "-1";
  host.style.background = "#ffffff";
  document.body.appendChild(host);

  try {
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "a4",
      compress: true,
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < studentReports.length; i += 1) {
      host.innerHTML = buildStudentPageHtml(organizationName, month, studentReports[i]);
      const pageEl = host.firstElementChild;
      const canvas = await html2canvas(pageEl, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
      });
      const imgData = canvas.toDataURL("image/jpeg", 0.92);
      const imgHeight = Math.min(pageHeight, (canvas.height * pageWidth) / canvas.width);

      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, 0, pageWidth, imgHeight);
    }

    const finalName = fileName || `madrasacore-report-${month}.pdf`;
    const blob = pdf.output("blob");
    const dataUri = pdf.output("datauristring");
    const base64 = dataUri.includes(",") ? dataUri.split(",")[1] : "";
    return { blob, base64, fileName: finalName };
  } finally {
    host.remove();
  }
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
