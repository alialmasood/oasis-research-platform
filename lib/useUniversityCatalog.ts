"use client";

import { useEffect, useState } from "react";
import { catalogFromStatic, type UniversityCatalog } from "@/lib/universityCatalogShared";

export function useUniversityCatalog() {
  const [catalog, setCatalog] = useState<UniversityCatalog>(() => catalogFromStatic());

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/university-catalog", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as UniversityCatalog;
        if (!cancelled && Array.isArray(data.entities) && data.departmentsByEntity) {
          setCatalog(data);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return catalog;
}
