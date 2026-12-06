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
  const config = runtime.enabled ? getFirebasePublicClientConfig() : null;
  return pushJson(
    {
      enabled: runtime.enabled,
      required: runtime.required,
      configured: Boolean(config),
      gateActive: runtime.gateActive,
      config,
    },
    { status: 200 }
  );
}
