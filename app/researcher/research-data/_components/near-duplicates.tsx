"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cardShell, fmtNum, yearLabel, type WorkItem } from "./analytics-shared";
import { cn } from "@/lib/utils";

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(title: string): Set<string> {
  return new Set(normalizeTitle(title).split(" ").filter((t) => t.length > 2));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
}

export type NearDuplicatePair = {
  left: WorkItem;
  right: WorkItem;
  score: number;
  evidence: string[];
};

export function findNearDuplicatePairs(works: WorkItem[], minScore = 0.72): NearDuplicatePair[] {
  const pairs: NearDuplicatePair[] = [];
  const tokens = works.map((w) => tokenSet(w.title));
  for (let i = 0; i < works.length; i++) {
    for (let j = i + 1; j < works.length; j++) {
      const left = works[i]!;
      const right = works[j]!;
      const score = jaccard(tokens[i]!, tokens[j]!);
      if (score < minScore) continue;
      const sameYear = left.year != null && right.year != null && left.year === right.year;
      if (!sameYear && score < 0.85) continue;
      const leftDoi = left.doi?.trim().toLowerCase() || null;
      const rightDoi = right.doi?.trim().toLowerCase() || null;
      const doiConflict = Boolean(leftDoi && rightDoi && leftDoi !== rightDoi);
      const evidence = [
        `تشابه ≈ ${Math.round(score * 100)}%`,
        sameYear ? `سنة ${yearLabel(left.year)}` : "سنوات مختلفة",
        doiConflict ? "DOI مختلف — لا دمج تلقائي" : leftDoi || rightDoi ? "DOI جزئي/متطابق" : "بدون DOI",
      ];
      pairs.push({ left, right, score, evidence });
    }
  }
  return pairs.sort((a, b) => b.score - a.score).slice(0, 12);
}

export function NearDuplicatesPanel({ works }: { works: WorkItem[] }) {
  const pairs = useMemo(() => findNearDuplicatePairs(works), [works]);
  const [open, setOpen] = useState(false);
  if (!pairs.length) return null;

  return (
    <div className={cn(cardShell, "overflow-hidden")}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start touch-manipulation hover:bg-slate-50/80"
      >
        <div className="flex min-w-0 items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="text-sm font-medium text-slate-800">تكرارات محتملة</span>
          <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800 tabular-nums">
            {fmtNum(pairs.length)}
          </Badge>
          <span className="hidden text-[11px] text-slate-500 sm:inline">
            للمراجعة فقط · بلا دمج أو حذف تلقائي
          </span>
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>

      {open ? (
        <div className="space-y-2.5 border-t border-slate-100 px-3.5 py-3">
          {pairs.map((p) => (
            <div
              key={`${p.left.id}-${p.right.id}`}
              className="rounded-lg border border-slate-100 bg-slate-50/40 px-3 py-2.5"
            >
              <div className="mb-2 flex flex-wrap gap-1">
                {p.evidence.map((e) => (
                  <Badge
                    key={e}
                    variant="outline"
                    className="border-amber-200/80 bg-white text-[10px] text-amber-900"
                  >
                    {e}
                  </Badge>
                ))}
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {[p.left, p.right].map((w) => (
                  <div key={w.id} className="min-w-0 rounded-md border border-slate-100 bg-white px-2.5 py-2">
                    <p className="line-clamp-2 text-xs font-medium text-slate-900" dir="auto">
                      {w.title}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500" dir="ltr">
                      {yearLabel(w.year)}
                      {w.doi ? ` · ${w.doi}` : ""}
                      {" · "}
                      {w.sources.map((s) => s.source).join(", ") || "—"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-slate-500"
            onClick={() => setOpen(false)}
          >
            طي القائمة
          </Button>
        </div>
      ) : null}
    </div>
  );
}
