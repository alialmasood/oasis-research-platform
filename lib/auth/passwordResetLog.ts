import { randomBytes } from "crypto";

export type PasswordResetLogOutcome =
  | "feature_disabled"
  | "invalid_input"
  | "request_rate_limited"
  | "user_not_found"
  | "user_ineligible"
  | "account_rate_limited"
  | "global_email_limit_reached"
  | "token_created"
  | "email_sent"
  | "smtp_failed"
  | "password_reset_success"
  | "token_create_failed"
  | "smtp_not_configured"
  | "app_base_url_missing";

export function createPasswordResetRequestId(): string {
  return `pr_${randomBytes(8).toString("hex")}`;
}

/**
 * سجلات تشخيصية آمنة — بدون بريد/كلمات مرور/رموز/روابط كاملة.
 */
export function logPasswordResetEvent(input: {
  requestId: string;
  outcome: PasswordResetLogOutcome;
  meta?: Record<string, string | number | boolean | null | undefined>;
}): void {
  const safeMeta: Record<string, string | number | boolean | null> = {};
  if (input.meta) {
    for (const [key, value] of Object.entries(input.meta)) {
      if (value === undefined) continue;
      // حظر مفاتيح حساسة بالاسم
      if (
        /email|password|token|cookie|secret|smtp|url|link|authorization/i.test(
          key
        )
      ) {
        continue;
      }
      safeMeta[key] = value;
    }
  }

  console.info(
    JSON.stringify({
      scope: "password_reset",
      requestId: input.requestId,
      outcome: input.outcome,
      ts: new Date().toISOString(),
      ...safeMeta,
    })
  );
}
