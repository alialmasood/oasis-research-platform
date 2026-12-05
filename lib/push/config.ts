/**
 * Server-side Firebase / Web Push configuration.
 * Mandatory gating is controlled only by server env — never by the client.
 */

import { isFirebaseAdminConfigured } from "./credentials";

function envFlag(name: string, fallback = false): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

export type FirebasePublicClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
};

export function isFirebasePushEnabled(): boolean {
  return envFlag("FIREBASE_PUSH_ENABLED", false);
}

export function isFirebasePushRequired(): boolean {
  return envFlag("FIREBASE_PUSH_REQUIRED", false);
}

export function getFirebasePublicClientConfig(): FirebasePublicClientConfig | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "";
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "";
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  const messagingSenderId =
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? "";
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "";
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim() ?? "";

  if (
    !apiKey ||
    !authDomain ||
    !projectId ||
    !messagingSenderId ||
    !appId ||
    !vapidKey
  ) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    messagingSenderId,
    appId,
    vapidKey,
  };
}

export function isFirebaseClientConfigured(): boolean {
  return getFirebasePublicClientConfig() !== null;
}

/**
 * Gate is enforced only when push is enabled, required, and client config is complete.
 * Emergency unlock: set FIREBASE_PUSH_REQUIRED=false (server env) and restart.
 */
export function isMandatoryPushGateActive(): boolean {
  return (
    isFirebasePushEnabled() &&
    isFirebasePushRequired() &&
    isFirebaseClientConfigured()
  );
}

export function getPushRuntimeStatus() {
  const enabled = isFirebasePushEnabled();
  const required = isFirebasePushRequired();
  const configured = isFirebaseClientConfigured();
  const adminConfigured = isFirebaseAdminConfigured();
  return {
    enabled,
    required,
    configured,
    adminConfigured,
    sendReady: enabled && configured && adminConfigured,
    gateActive: enabled && required && configured,
    /** required requested but cannot safely enforce */
    misconfiguredRequired: required && (!enabled || !configured),
  };
}
