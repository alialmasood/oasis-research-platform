"use client";

import Link from "next/link";
import { Award } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/** بطاقة مختصرة؛ الاقتراحات تظهر في بطاقة «اقتراحات لتحسين نقاطك» وحدها */
export function EvaluationCard({ score }: { score: number }) {
  const width = Math.min(100, Math.max(0, score));
  return (
    <Card className="gap-3 rounded-xl border-slate-200 p-4 shadow-sm md:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-navy md:text-base">
          <Award className="h-5 w-5 shrink-0 text-gold" />
          التقييم
        </h3>
        <p className="tabular-nums text-slate-600" dir="ltr">
          <span className="text-2xl font-bold text-navy">{score}</span>
          <span className="text-sm"> / 100</span>
        </p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-label="درجة التقييم"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={width}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
      <Button asChild variant="outline" size="sm" className="self-start">
        <Link href="/researcher/evaluation">عرض تفاصيل التقييم</Link>
      </Button>
    </Card>
  );
}
