import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyPushSupport,
  isAppleDeviceFromSnapshot,
  isLikelyInAppBrowserFromUa,
  isSafariFromUa,
  type RuntimeCapabilitySnapshot,
} from "./support";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1";
const IPHONE_WHATSAPP =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/24.0.0";
const IPHONE_WKWEBVIEW_FAKE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1";
const IPHONE_TELEGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1 Telegram";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36";
const DESKTOP_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36";

function snap(
  partial: Partial<RuntimeCapabilitySnapshot> &
    Pick<RuntimeCapabilitySnapshot, "userAgent">
): RuntimeCapabilitySnapshot {
  return {
    platform: "iPhone",
    maxTouchPoints: 5,
    standaloneNavigator: false,
    displayModeStandalone: false,
    hasNotificationApi: false,
    hasServiceWorker: true,
    hasPushManager: false,
    notificationPermission: "unsupported",
    ...partial,
  };
}

describe("Apple / Safari detection", () => {
  it("detects Safari vs Chrome vs in-app on iPhone", () => {
    assert.equal(isSafariFromUa(IPHONE_SAFARI), true);
    assert.equal(isSafariFromUa(IPHONE_CHROME), false);
    assert.equal(isLikelyInAppBrowserFromUa(IPHONE_WHATSAPP), true);
    assert.equal(isSafariFromUa(IPHONE_WHATSAPP), false);
    assert.equal(isSafariFromUa(DESKTOP_CHROME), false);
  });

  it("does not treat WKWebView Safari token without Version/ as Safari", () => {
    assert.equal(isSafariFromUa(IPHONE_WKWEBVIEW_FAKE_SAFARI), false);
    assert.equal(
      classifyPushSupport(snap({ userAgent: IPHONE_WKWEBVIEW_FAKE_SAFARI })).kind,
      "ios_open_in_safari"
    );
  });

  it("classifies Telegram in-app as Safari handoff", () => {
    assert.equal(isLikelyInAppBrowserFromUa(IPHONE_TELEGRAM), true);
    assert.equal(isSafariFromUa(IPHONE_TELEGRAM), false);
    assert.equal(
      classifyPushSupport(snap({ userAgent: IPHONE_TELEGRAM })).kind,
      "ios_open_in_safari"
    );
  });

  it("detects iPadOS desktop UA as Apple", () => {
    assert.equal(
      isAppleDeviceFromSnapshot({
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
        platform: "MacIntel",
        maxTouchPoints: 5,
      }),
      true
    );
  });
});

describe("classifyPushSupport Phase 5.1", () => {
  it("Safari iPhone without PushManager is ios_requires_pwa (not unsupported)", () => {
    const result = classifyPushSupport(
      snap({
        userAgent: IPHONE_SAFARI,
        hasNotificationApi: false,
        hasPushManager: false,
      })
    );
    assert.equal(result.kind, "ios_requires_pwa");
    assert.equal(result.platform, "ios");
  });

  it("Chrome iPhone without standalone is ios_open_in_safari", () => {
    const result = classifyPushSupport(
      snap({ userAgent: IPHONE_CHROME })
    );
    assert.equal(result.kind, "ios_open_in_safari");
  });

  it("WhatsApp in-app browser is ios_open_in_safari", () => {
    const result = classifyPushSupport(
      snap({ userAgent: IPHONE_WHATSAPP })
    );
    assert.equal(result.kind, "ios_open_in_safari");
    assert.equal(result.isLikelyInAppBrowser, true);
  });

  it("standalone iPhone with APIs is supported", () => {
    const result = classifyPushSupport(
      snap({
        userAgent: IPHONE_SAFARI,
        displayModeStandalone: true,
        standaloneNavigator: true,
        hasNotificationApi: true,
        hasPushManager: true,
        hasServiceWorker: true,
        notificationPermission: "default",
      })
    );
    assert.equal(result.kind, "supported");
    assert.equal(result.isStandalone, true);
  });

  it("standalone iPhone missing PushManager is ios_unsupported", () => {
    const result = classifyPushSupport(
      snap({
        userAgent: IPHONE_SAFARI,
        displayModeStandalone: true,
        hasNotificationApi: true,
        hasPushManager: false,
        hasServiceWorker: true,
        notificationPermission: "default",
      })
    );
    assert.equal(result.kind, "ios_unsupported");
  });

  it("Android without APIs stays unsupported; with APIs supported", () => {
    assert.equal(
      classifyPushSupport(
        snap({
          userAgent: ANDROID_CHROME,
          platform: "Linux armv8l",
          maxTouchPoints: 5,
          hasNotificationApi: false,
          hasPushManager: false,
        })
      ).kind,
      "unsupported"
    );
    assert.equal(
      classifyPushSupport(
        snap({
          userAgent: ANDROID_CHROME,
          platform: "Linux armv8l",
          hasNotificationApi: true,
          hasPushManager: true,
          hasServiceWorker: true,
          notificationPermission: "default",
        })
      ).kind,
      "supported"
    );
  });

  it("Windows desktop with APIs is supported", () => {
    const result = classifyPushSupport(
      snap({
        userAgent: DESKTOP_CHROME,
        platform: "Win32",
        maxTouchPoints: 0,
        hasNotificationApi: true,
        hasPushManager: true,
        hasServiceWorker: true,
        notificationPermission: "granted",
      })
    );
    assert.equal(result.kind, "supported");
    assert.equal(result.platform, "desktop");
  });
});
