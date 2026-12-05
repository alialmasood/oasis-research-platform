import { buildGoogleScholarProfileUrl } from "@/lib/research/externalProfileMetrics";
import type {
  FetchOutcome,
  GoogleScholarPayload,
  NullableMetric,
} from "../types";

function m(reason: string): NullableMetric {
  return { value: null, available: false, reason };
}

/**
 * Google Scholar has no official public metrics API we use here.
 * Sync fills metrics via DOM/screenshot capture when enabled.
 */
export async function fetchGoogleScholarSource(
  userId: string
): Promise<FetchOutcome> {
  const id = userId.trim();
  if (!id) {
    return {
      status: "MISSING_LINK",
      externalId: "",
      errorCode: "MISSING_LINK",
      errorMessage: "رابط Google Scholar غير موجود.",
      payload: null,
    };
  }

  const payload: GoogleScholarPayload = {
    source: "GOOGLE_SCHOLAR",
    externalId: id,
    profileUrl: buildGoogleScholarProfileUrl(id),
    displayName: null,
    affiliation: null,
    verifiedEmail: null,
    interests: [],
    citationsAll: m("pending_capture"),
    citationsRecent: m("pending_capture"),
    hIndexAll: m("pending_capture"),
    hIndexRecent: m("pending_capture"),
    i10IndexAll: m("pending_capture"),
    i10IndexRecent: m("pending_capture"),
    citationsByYear: {},
    publications: [],
    publicationsRetrieved: 0,
    publicationsTruncated: false,
    metricsSource: "unavailable",
    notes: [
      "لا تتوفر واجهة رسمية لمؤشرات Google Scholar — يُستخدم التقاط الصفحة عند التفعيل.",
    ],
  };

  return {
    status: "UNAVAILABLE",
    externalId: id,
    errorCode: "NO_PUBLIC_API",
    errorMessage: "بانتظار التقاط مؤشرات Google Scholar من الصفحة.",
    payload,
  };
}
