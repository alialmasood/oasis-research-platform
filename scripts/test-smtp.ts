/**
 * اختبار SMTP يدوي لبيئة Development فقط.
 *
 * أمثلة:
 *   npx tsx scripts/test-smtp.ts --verify
 *   npx tsx scripts/test-smtp.ts --send you@example.com
 *
 * لا يُشغَّل تلقائيًا مع build أو dev.
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env" });

async function main() {
  const args = process.argv.slice(2);
  const verifyOnly = args.includes("--verify") || args.length === 0;
  const sendIdx = args.indexOf("--send");
  const to = sendIdx >= 0 ? args[sendIdx + 1] : undefined;

  if (sendIdx >= 0 && !to) {
    console.error("Usage: npx tsx scripts/test-smtp.ts --send recipient@example.com");
    process.exit(1);
  }

  const { getSmtpConfig, isSmtpConfigured } = await import("../lib/mail/smtp");
  const { sendMail, verifySmtpConnection } = await import("../lib/mail/send");

  const configured = isSmtpConfigured();
  const cfg = getSmtpConfig();

  console.log("SMTP configured:", configured);
  if (cfg) {
    console.log("Host:", cfg.host);
    console.log("Port:", cfg.port);
    console.log("Secure:", cfg.secure);
    console.log("User:", cfg.user);
    console.log("From:", `${cfg.fromName} <${cfg.fromEmail}>`);
    console.log("Password set:", Boolean(cfg.password));
  }

  if (!configured) {
    console.error("SMTP is not fully configured. Set SMTP_* vars in .env first.");
    process.exit(2);
  }

  if (verifyOnly && !to) {
    const result = await verifySmtpConnection();
    console.log("verify():", result);
    process.exit(result.ok ? 0 : 3);
  }

  if (to) {
    const verify = await verifySmtpConnection();
    console.log("verify():", verify);
    if (!verify.ok) {
      process.exit(3);
    }

    const result = await sendMail({
      to,
      subject: "اختبار SMTP | واحة الباحث",
      text: "هذه رسالة اختبار من منصة واحة الباحث. يمكنكم تجاهلها.",
      html: "<p dir=\"rtl\">هذه رسالة اختبار من منصة واحة الباحث. يمكنكم تجاهلها.</p>",
    });

    console.log("send result:", result.ok ? { ok: true, messageId: result.messageId } : result);
    process.exit(result.ok ? 0 : 4);
  }
}

main().catch((error) => {
  console.error("SMTP test failed:", error instanceof Error ? error.name : "UNKNOWN");
  process.exit(1);
});
