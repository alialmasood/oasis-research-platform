export const ENTITY_MANAGER_ROLE = "ENTITY_MANAGER";

export const ENTITY_ACCOUNT_KINDS = ["DEAN", "CENTER_DIRECTOR"] as const;
export type EntityAccountKind = (typeof ENTITY_ACCOUNT_KINDS)[number];

export const ENTITY_ACCOUNT_KIND_LABEL: Record<EntityAccountKind, string> = {
  DEAN: "حساب عميد",
  CENTER_DIRECTOR: "حساب مدير مركز",
};

export function kindForEntityCatalog(kind: "college" | "center" | "other"): EntityAccountKind {
  return kind === "college" ? "DEAN" : "CENTER_DIRECTOR";
}

export function isEntityAccountKind(value: string | null | undefined): value is EntityAccountKind {
  return value === "DEAN" || value === "CENTER_DIRECTOR";
}

const EASY_LETTERS = "abcdefghjkmnpqrstuvwxyz";
const EASY_DIGITS = "23456789";

export function generateEasyPassword(length = 8): string {
  const chars: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    chars.push(EASY_LETTERS[Math.floor(Math.random() * EASY_LETTERS.length)]!);
  }
  for (let i = 0; i < 4; i += 1) {
    chars.push(EASY_DIGITS[Math.floor(Math.random() * EASY_DIGITS.length)]!);
  }
  while (chars.length < length) {
    chars.push(EASY_DIGITS[Math.floor(Math.random() * EASY_DIGITS.length)]!);
  }
  return chars.join("").slice(0, length);
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string): boolean {
  return /^[a-z0-9._-]{3,40}$/.test(value);
}

export function suggestUsername(kind: EntityAccountKind, index: number): string {
  const prefix = kind === "DEAN" ? "dean" : "center";
  return `${prefix}${String(index).padStart(2, "0")}`;
}

export type CreatedEntityAccount = {
  entity: string;
  username: string;
  password: string;
  kind: EntityAccountKind;
  displayName: string;
};

export function createdAccountsExcelRows(accounts: CreatedEntityAccount[]) {
  return accounts.map((item) => ({
    التشكيل: item.entity,
    "نوع الحساب": ENTITY_ACCOUNT_KIND_LABEL[item.kind],
    "اسم المستخدم": item.username,
    "كلمة المرور": item.password,
  }));
}
