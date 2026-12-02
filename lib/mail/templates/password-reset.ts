export type PasswordResetEmailInput = {
  resetUrl: string;
  ttlMinutes: number;
  recipientName?: string | null;
  logoUrl?: string | null;
};

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

const BRAND_BLUE = "#2563EB";
const BRAND_NAVY = "#0B1F4A";

export function renderPasswordResetEmail(
  input: PasswordResetEmailInput
): RenderedEmail {
  const subject = "استعادة كلمة المرور | واحة الباحث - جامعة البصرة";
  const ttl = Math.max(1, Math.floor(input.ttlMinutes));
  const greetingName = input.recipientName?.trim() || null;
  const greeting = greetingName ? `تحية طيبة، ${greetingName}` : "تحية طيبة،";
  const logoBlock = input.logoUrl
    ? `<img src="${escapeHtml(input.logoUrl)}" alt="شعار جامعة البصرة" width="72" height="72" style="display:block;margin:0 auto 16px;border:0;border-radius:999px;background:#fff;padding:6px;" />`
    : "";

  const text = [
    greeting,
    "",
    "تلقينا طلبًا لاستعادة كلمة المرور الخاصة بحسابكم في منصة واحة الباحث التابعة لجامعة البصرة.",
    "",
    "لتعيين كلمة مرور جديدة، افتحوا الرابط التالي:",
    input.resetUrl,
    "",
    `هذا الرابط صالح لمدة ${ttl} دقيقة ويمكن استخدامه مرة واحدة فقط.`,
    "",
    "إذا لم تتقدموا بطلب استعادة كلمة المرور، يرجى تجاهل هذه الرسالة. لن يتم تغيير كلمة المرور الحالية ما لم تكتمل عملية الاستعادة.",
    "",
    "مع التحيات والتقدير،",
    "إدارة منصة واحة الباحث",
    "جامعة البصرة",
    "",
    "هذه رسالة آلية، يرجى عدم الرد عليها.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Tahoma,'Segoe UI',Cairo,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:${BRAND_NAVY};padding:24px 20px;text-align:center;">
              ${logoBlock}
              <div style="font-size:22px;font-weight:700;color:#FFFFFF;line-height:1.4;">واحة الباحث</div>
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.08em;color:rgba(255,255,255,0.72);margin-top:6px;">Oasis Research Platform</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 8px;text-align:right;">
              <div style="font-size:18px;font-weight:700;color:${BRAND_NAVY};margin-bottom:14px;">استعادة كلمة المرور</div>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.9;color:#334155;">${escapeHtml(greeting)}</p>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.9;color:#334155;">
                تلقينا طلبًا لاستعادة كلمة المرور الخاصة بحسابكم في منصة واحة الباحث التابعة لجامعة البصرة.
              </p>
              <p style="margin:0 0 22px;font-size:15px;line-height:1.9;color:#334155;">
                لتعيين كلمة مرور جديدة، يرجى الضغط على الزر أدناه.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 22px;">
                <tr>
                  <td align="center" bgcolor="${BRAND_BLUE}" style="border-radius:12px;">
                    <a href="${escapeHtml(input.resetUrl)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">
                      استعادة كلمة المرور
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.8;color:#64748B;">
                هذا الرابط صالح لمدة ${ttl} دقيقة ويمكن استخدامه مرة واحدة فقط.
              </p>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.8;color:#64748B;">
                إذا لم تتقدموا بطلب استعادة كلمة المرور، يرجى تجاهل هذه الرسالة. لن يتم تغيير كلمة المرور الحالية ما لم تكتمل عملية الاستعادة.
              </p>
              <p style="margin:18px 0 0;font-size:14px;line-height:1.8;color:#334155;">
                مع التحيات والتقدير،<br />
                <strong>إدارة منصة واحة الباحث</strong><br />
                جامعة البصرة
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 24px 24px;text-align:right;border-top:1px solid #E2E8F0;">
              <p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:#94A3B8;">
                إذا لم يعمل الزر، انسخوا الرابط التالي والصقوه في المتصفح:
              </p>
              <p style="margin:0 0 14px;font-size:12px;line-height:1.7;word-break:break-all;color:${BRAND_BLUE};">
                <a href="${escapeHtml(input.resetUrl)}" style="color:${BRAND_BLUE};text-decoration:underline;">${escapeHtml(input.resetUrl)}</a>
              </p>
              <p style="margin:0;font-size:11px;line-height:1.7;color:#94A3B8;">
                هذه رسالة آلية، يرجى عدم الرد عليها.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
