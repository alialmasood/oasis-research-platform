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

const FORMATION_USERNAME: Record<string, string> = {
  "كلية الاداب": "arts",
  "كلية الادارة والاقتصاد": "adecon",
  "كلية الادارة والاقتصاد - القرنة": "qurnaeco",
  "كلية التربية البدنية وعلوم الرياضة": "sport",
  "كلية التربية - القرنة": "qurnaedu",
  "كلية التربية للبنات": "womenedu",
  "كلية التربية للعلوم الانسانية": "humanedu",
  "كلية التربية للعلوم الصرفة": "pureedu",
  "كلية التمريض": "nursing",
  "كلية الزراعة": "agri",
  "كلية الصيدلة": "pharmacy",
  "كلية الطب": "medicine",
  "كلية الطب البيطري": "vetmed",
  "كلية العلوم": "science",
  "كلية الفنون الجميلة": "finearts",
  "كلية القانون و السياسة": "law",
  "كلية الهندسة": "engineer",
  "كلية علوم الحاسوب وتكنولوجيا المعلومات": "csit",
  "كلية طب الاسنان": "dentist",
  "كلية طب الزهراء": "zahraa",
  "كلية علوم البحار": "marine",
  "المكتبة المركزية": "library",
  "مركز دراسات البصرة والخليج العربي": "gulfstd",
  "مركز علوم البحار": "marsci",
  "مركز ابحاث البوليمر": "polymer",
  "مركز ابحاث النخيل": "datepalm",
  "مركز الارشاد التربوي والصحة النفسية": "counsel",
  "مركز التطوير والتعليم المستمر": "contedu",
  "مركز تكنولوجيا المعلومات والاتصالات": "ict",
};

const ARABIC_TO_LATIN: Record<string, string> = {
  ا: "a",
  أ: "a",
  إ: "i",
  آ: "a",
  ب: "b",
  ت: "t",
  ث: "th",
  ج: "j",
  ح: "h",
  خ: "kh",
  د: "d",
  ذ: "th",
  ر: "r",
  ز: "z",
  س: "s",
  ش: "sh",
  ص: "s",
  ض: "d",
  ط: "t",
  ظ: "z",
  ع: "a",
  غ: "gh",
  ف: "f",
  ق: "q",
  ك: "k",
  ل: "l",
  م: "m",
  ن: "n",
  ه: "h",
  و: "w",
  ي: "y",
  ى: "a",
  ة: "a",
  ء: "",
  ؤ: "w",
  ئ: "y",
};

function normalizeEntityKey(value: string): string {
  return value
    .trim()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
}

function latinSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function clipFormationUsername(value: string): string {
  const slug = latinSlug(value).slice(0, 8);
  if (slug.length >= 3) return slug;
  return `${slug}user`.slice(0, 8);
}

function fallbackFormationUsername(entityName: string): string {
  const latin = latinSlug(entityName);
  if (latin.length >= 3) return clipFormationUsername(latin);

  const stripped = entityName
    .replace(/كلية|مركز|قسم|أبحاث|ابحاث|دراسات/g, " ")
    .replace(/[^\u0600-\u06FF\s]/g, " ");
  let transliterated = "";
  for (const char of stripped) {
    transliterated += ARABIC_TO_LATIN[char] ?? "";
  }
  return clipFormationUsername(transliterated);
}

const FORMATION_USERNAME_BY_KEY = new Map(
  Object.entries(FORMATION_USERNAME).map(([name, username]) => [normalizeEntityKey(name), username])
);

export function formationUsernameBase(entityName: string): string {
  const mapped = FORMATION_USERNAME_BY_KEY.get(normalizeEntityKey(entityName));
  if (mapped) return mapped;
  return fallbackFormationUsername(entityName);
}

export function suggestUsername(entityName: string, used: Iterable<string> = []): string {
  const reserved = new Set(Array.from(used, (value) => value.trim().toLowerCase()));
  const root = clipFormationUsername(formationUsernameBase(entityName));
  if (!reserved.has(root)) return root;

  for (let index = 2; index < 100; index += 1) {
    const suffix = String(index);
    const candidate = `${root.slice(0, 8 - suffix.length)}${suffix}`;
    if (candidate.length >= 3 && !reserved.has(candidate)) return candidate;
  }

  throw new Error(`تعذر توليد اسم مستخدم لـ ${entityName}`);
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
