import {
  buildResearchGateProfileUrl,
} from "@/lib/research/externalProfileMetrics";
import type { FetchOutcome, NullableMetric, ResearchGatePayload } from "../types";

function m(reason: string): NullableMetric {
  return { value: null, available: false, reason };
}

/**
 * ResearchGate has no public metrics API we use here.
 * Sync path fills metrics via screenshot/DOM capture when enabled.
 */
export async function fetchResearchGateSource(
  slug: string
): Promise<FetchOutcome> {
  const id = slug.trim();
  if (!id) {
    return {
      status: "MISSING_LINK",
      externalId: "",
      errorCode: "MISSING_LINK",
      errorMessage: "رابط ResearchGate غير موجود.",
      payload: null,
    };
  }

  const payload: ResearchGatePayload = {
    source: "RESEARCHGATE",
    externalId: id,
    profileUrl: buildResearchGateProfileUrl(id),
    displayName: null,
    affiliation: null,
    position: null,
    verified: false,
    researchInterestScore: m("pending_capture"),
    citations: m("pending_capture"),
    hIndex: m("pending_capture"),
    reads: m("pending_capture"),
    researchItemsCount: m("pending_capture"),
    items: [],
    itemsRetrieved: 0,
    itemsTruncated: false,
    metricsSource: "unavailable",
    notes: [
      "لا تتوفر واجهة عامة لمؤشرات ResearchGate — يُستخدم التقاط الصفحة عند التفعيل.",
    ],
  };

  return {
    status: "UNAVAILABLE",
    externalId: id,
    errorCode: "NO_PUBLIC_API",
    errorMessage: "بانتظار التقاط مؤشرات ResearchGate من الصفحة.",
    payload,
  };
}
