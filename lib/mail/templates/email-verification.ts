import type { RenderedEmail } from "./password-reset";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderEmailVerificationEmail(input: {
  verifyUrl: string;
  ttlHours: number;
  recipientName: string | null;
  logoUrl: string;
}): RenderedEmail {
  const subject = "تفعيل الحساب | واحة الباحث - جامعة البصرة";
  const name = input.recipientName?.trim();
  const greeting = name ? `تحية طيبة، ${name}` : "تحية طيبة،";
  const intro =
    "تم إنشاء حساب بهذا البريد في منصة واحة الباحث التابعة لجامعة البصرة. لتفعيله، افتحوا الرابط ثم سجّلوا الدخول بكلمة المرور التي اخترتموها.";
  const validity = `الرابط صالح لمدة ${input.ttlHours} ساعة.`;
  const ignore =
    "إذا لم تنشئوا هذا الحساب فتجاهلوا الرسالة، ولن يُفعّل الحساب.";
  const url = escapeHtml(input.verifyUrl);

  return {
    subject,
    text: [greeting, "", intro, "", input.verifyUrl, "", validity, ignore, "", "إدارة منصة واحة الباحث", "جامعة البصرة"].join("\n"),
    html: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="UTF-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#F1F5F9;font-family:Tahoma,'Segoe UI',Arial,sans-serif;color:#334155;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
    <tr><td style="background:#0B1F4A;padding:24px 20px;text-align:center;color:#FFFFFF;font-size:22px;font-weight:700;">
      <img src="${escapeHtml(input.logoUrl)}" alt="شعار جامعة البصرة" width="72" height="72" style="display:block;margin:0 auto 16px;border-radius:999px;background:#fff;padding:6px;" />
      واحة الباحث
    </td></tr>
    <tr><td style="padding:28px 24px;text-align:right;font-size:15px;line-height:1.9;">
      <p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 22px;">${intro}</p>
      <p style="margin:0 0 22px;text-align:center;">
        <a href="${url}" style="display:inline-block;padding:14px 28px;background:#2563EB;color:#FFFFFF;font-weight:700;text-decoration:none;border-radius:12px;">تفعيل الحساب</a>
      </p>
      <p style="margin:0 0 14px;font-size:13px;word-break:break-all;" dir="ltr">${url}</p>
      <p style="margin:0;font-size:13px;color:#64748B;">${validity} ${ignore}</p>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
