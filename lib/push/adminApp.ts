import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getMessaging, type Messaging } from "firebase-admin/messaging";
import { isFirebasePushEnabled } from "./config";
import { isFirebaseAdminConfigured, loadServiceAccount } from "./credentials";

export { isFirebaseAdminConfigured } from "./credentials";

let cachedApp: App | null = null;
let initAttempted = false;
let initFailed = false;

export function getFirebaseAdminMessaging(): Messaging | null {
  if (!isFirebasePushEnabled()) return null;
  if (initFailed) return null;

  if (!initAttempted) {
    initAttempted = true;
    try {
      const existing = getApps()[0];
      if (existing) {
        cachedApp = existing;
      } else {
        const account = loadServiceAccount();
        if (!account) {
          initFailed = true;
          return null;
        }
        cachedApp = initializeApp({
          credential: cert({
            projectId: account.project_id,
            clientEmail: account.client_email!,
            privateKey: account.private_key!,
          }),
        });
      }
    } catch {
      initFailed = true;
      console.error("[push] firebase-admin initialization failed");
      return null;
    }
  }

  if (!cachedApp) return null;
  try {
    return getMessaging(cachedApp);
  } catch {
    return null;
  }
}

/** Test helper — do not use in production paths. */
export function resetFirebaseAdminForTests() {
  cachedApp = null;
  initAttempted = false;
  initFailed = false;
}
