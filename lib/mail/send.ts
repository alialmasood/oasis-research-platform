import { getMailFromAddress, getMailTransporter, isSmtpConfigured } from "./smtp";

export type SendMailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

export type SendMailResult =
  | { ok: true; messageId?: string }
  | { ok: false; code: "SMTP_NOT_CONFIGURED" | "SEND_FAILED" };

/**
 * إرسال بريد عبر الخدمة المركزية.
 * لا يرمي أخطاء تُوقف الطلبات العامة — يعيد نتيجة منظمة دون كشف تفاصيل SMTP.
 */
export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  if (!isSmtpConfigured()) {
    return { ok: false, code: "SMTP_NOT_CONFIGURED" };
  }

  const transporter = getMailTransporter();
  const from = getMailFromAddress();
  if (!transporter || !from) {
    return { ok: false, code: "SMTP_NOT_CONFIGURED" };
  }

  try {
    const info = await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      headers: {
        "X-Auto-Response-Suppress": "All",
        ...input.headers,
      },
    });

    return { ok: true, messageId: info.messageId };
  } catch (error) {
    console.error("[mail] send failed", {
      code:
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code ?? "UNKNOWN")
          : "UNKNOWN",
    });
    return { ok: false, code: "SEND_FAILED" };
  }
}

export async function verifySmtpConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  errorCode?: string;
}> {
  if (!isSmtpConfigured()) {
    return { ok: false, configured: false, errorCode: "SMTP_NOT_CONFIGURED" };
  }

  const transporter = getMailTransporter();
  if (!transporter) {
    return { ok: false, configured: false, errorCode: "SMTP_NOT_CONFIGURED" };
  }

  try {
    await transporter.verify();
    return { ok: true, configured: true };
  } catch (error) {
    console.error("[mail] verify failed", {
      code:
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code ?? "UNKNOWN")
          : "UNKNOWN",
    });
    return { ok: false, configured: true, errorCode: "VERIFY_FAILED" };
  }
}
