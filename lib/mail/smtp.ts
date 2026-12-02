import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

export type SmtpRuntimeConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
  fromEmail: string;
};

let cachedTransporter: Transporter | null = null;
let cachedConfigKey: string | null = null;

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

/**
 * يقرأ إعدادات SMTP من البيئة دون كشف الأسرار.
 * يعيد null إذا كانت الإعدادات غير مكتملة — دون رمي خطأ يوقف التطبيق.
 */
export function getSmtpConfig(): SmtpRuntimeConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD ?? "";
  const fromEmail =
    process.env.SMTP_FROM_EMAIL?.trim() || user || "";
  const fromName =
    process.env.SMTP_FROM_NAME?.trim() || "واحة الباحث - جامعة البصرة";
  const portRaw = process.env.SMTP_PORT?.trim();
  const port = portRaw ? Number(portRaw) : 465;

  if (!host || !user || !password || !fromEmail || !Number.isFinite(port)) {
    return null;
  }

  return {
    host,
    port,
    secure: parseBoolean(process.env.SMTP_SECURE, port === 465),
    user,
    password,
    fromName,
    fromEmail,
  };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig() !== null;
}

function configKey(config: SmtpRuntimeConfig): string {
  return [config.host, config.port, config.secure, config.user, config.fromEmail].join("|");
}

/**
 * Lazy transporter — لا يُنشأ إلا عند الحاجة، ولا يفشل الاستيراد عند غياب SMTP.
 */
export function getMailTransporter(): Transporter | null {
  const config = getSmtpConfig();
  if (!config) {
    cachedTransporter = null;
    cachedConfigKey = null;
    return null;
  }

  const key = configKey(config);
  if (cachedTransporter && cachedConfigKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.password,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
    tls: {
      // لا تعطيل التحقق من الشهادات
      minVersion: "TLSv1.2",
    },
  });
  cachedConfigKey = key;
  return cachedTransporter;
}

export function getMailFromAddress(): string | null {
  const config = getSmtpConfig();
  if (!config) return null;
  return `"${config.fromName.replace(/"/g, "")}" <${config.fromEmail}>`;
}
