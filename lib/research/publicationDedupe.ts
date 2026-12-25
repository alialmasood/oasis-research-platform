import { normalizeDoi } from "@/lib/research/intelligence/normalize";

/**
 * مطابقة المنشور نفسه بين المصادر (ORCID / Scopus / Google Scholar / اليدوي).
 *
 * Google Scholar لا يوفّر DOI، لذلك المطابقة بمفتاح واحد (DOI وإلا العنوان)
 * تعدّ البحث نفسه مرتين. هنا نطابق بـ DOI أولاً ثم بالعنوان.
 */
export type PublicationIdentity = {
  title: string;
  year: number | null;
  doi: string | null;
};

/** العناوين القصيرة/العامة (مثل "Editorial") لا تُطابَق إلا بنفس السنة تماماً. */
const MIN_DISTINCTIVE_TITLE_LENGTH = 20;

export function publicationTitleKey(title: string): string {
  return title
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/gi, "&")
    .replace(/&(?:#\d+|#x[\da-f]+|[a-z]+);/gi, " ")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^\s*\[?\s*retracted(?:\s+article)?\s*\]?\s*[:\-–—]?\s*/i, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function yearsCompatible(
  a: number | null,
  b: number | null,
  distinctiveTitle: boolean
): boolean {
  if (a === b) return true;
  if (!distinctiveTitle) return false;
  // النشر الإلكتروني والورقي قد يختلفان بسنة واحدة بين المصادر.
  return a == null || b == null || Math.abs(a - b) <= 1;
}

type Group<T> = {
  items: T[];
  doi: string | null;
  years: Array<number | null>;
};

/**
 * يجمع العناصر التي تمثل المنشور نفسه، مع الحفاظ على ترتيب الإدخال.
 * منشوران لكل منهما DOI مختلف لا يُدمجان أبداً ولو تطابق العنوان.
 */
export function groupPublications<T>(
  items: readonly T[],
  identify: (item: T) => PublicationIdentity
): T[][] {
  const groups: Group<T>[] = [];
  const byDoi = new Map<string, Group<T>>();
  const byTitle = new Map<string, Group<T>[]>();

  // عناصر DOI أولاً كي لا تتوقف النتيجة على ترتيب المصادر.
  const prepared = items.map((item, order) => {
    const id = identify(item);
    return {
      item,
      order,
      year: id.year,
      doi: normalizeDoi(id.doi),
      titleKey: publicationTitleKey(id.title ?? ""),
    };
  });
  const ordered = [
    ...prepared.filter((p) => p.doi),
    ...prepared.filter((p) => !p.doi),
  ];
  const firstOrder = new Map<Group<T>, number>();

  for (const p of ordered) {
    if (!p.doi && !p.titleKey) continue;
    let group = p.doi ? byDoi.get(p.doi) : undefined;

    if (!group && !p.doi) {
      const distinctive = p.titleKey.length >= MIN_DISTINCTIVE_TITLE_LENGTH;
      const candidates = (byTitle.get(p.titleKey) ?? []).filter((g) =>
        g.years.some((y) => yearsCompatible(y, p.year, distinctive))
      );
      group =
        candidates.find((g) => g.years.includes(p.year)) ?? candidates[0];
    }

    if (!group) {
      group = { items: [], doi: p.doi, years: [] };
      groups.push(group);
      if (p.doi) byDoi.set(p.doi, group);
    }
    group.items.push(p.item);
    group.years.push(p.year);
    firstOrder.set(group, Math.min(firstOrder.get(group) ?? p.order, p.order));

    if (p.titleKey) {
      const list = byTitle.get(p.titleKey) ?? [];
      if (!list.includes(group)) list.push(group);
      byTitle.set(p.titleKey, list);
    }
  }

  return groups
    .sort((a, b) => firstOrder.get(a)! - firstOrder.get(b)!)
    .map((g) => g.items);
}
