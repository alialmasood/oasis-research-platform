import {
  getFirebasePublicClientConfig,
  getPushRuntimeStatus,
  pushJson,
} from "@/lib/push";

/**
 * Public Firebase web config for authenticated activation clients / messaging SW.
 * Never includes private service-account credentials.
 */
export async function GET() {
  const runtime = getPushRuntimeStatus();
  if (!runtime.enabled) {
    return pushJson(
      { enabled: false, configured: false, config: null },
      { status: 200 }
    );
  }

  const config = getFirebasePublicClientConfig();
  return pushJson({
    enabled: runtime.enabled,
    configured: Boolean(config),
    config,
  });
}
