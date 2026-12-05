# تفعيل وإرسال إشعارات الدفع — Phase 4

واحة الباحث · جامعة البصرة

## الحالة الافتراضية الآمنة

```env
FIREBASE_PUSH_ENABLED=false
FIREBASE_PUSH_REQUIRED=false
```

لا تفعّل الإرسال أو البوابة حتى اكتمال إعداد Firebase واختبار توصيل حقيقي.

للإنتاج المقصود بعد الاختبار:

```env
FIREBASE_PUSH_ENABLED=true
FIREBASE_PUSH_REQUIRED=true
```

## مسار الإرسال

1. منتج الأعمال يستدعي `createNotification` / `createNotifications`.
2. يُحفظ صف In-App في PostgreSQL.
3. إذا `created: true` وليس داخل معاملة مفتوحة → `schedulePushDelivery`.
4. للرسائل المباشرة داخل `prisma.$transaction`: يُجدول الدفع عبر `scheduleNotificationPush` **بعد** نجاح الـ commit.
5. `deliverPushForNotification` يرسل عبر `firebase-admin` إلى كل أجهزة المستخدم النشطة.
6. فشل FCM لا يُفشل إنشاء الإشعار الداخلي.

## ملفات أساسية

| الغرض | الملف / الدالة |
|---|---|
| تهيئة Admin SDK | `lib/push/adminApp.ts` → `getFirebaseAdminMessaging` |
| بيانات الاعتماد | `lib/push/credentials.ts` → `loadServiceAccount` |
| إرسال FCM | `lib/push/send.ts` → `deliverPushForNotification` |
| ربط الخدمة المركزية | `lib/notifications/service.ts` → `createNotification` / `scheduleNotificationPush` |
| رسائل مباشرة بعد commit | `lib/communicationRepo.ts` |
| SW خلفي | `app/firebase-messaging-sw.js/route.ts` |
| أمامي + الجرس | `components/push/ForegroundPushListener.tsx` |
| بوابة إلزامية | `components/push/MandatoryPushGate.tsx` |

## Service Workers

- PWA: `public/sw.js` بنطاق `/` عبر `PwaProvider`.
- FCM: `/firebase-messaging-sw.js` بنطاق `/firebase-cloud-messaging-push-scope` عبر `obtainFcmToken` — لا يستبدل SW التثبيت.

## إجراء الطوارئ

1. `FIREBASE_PUSH_REQUIRED=false` على الخادم.
2. أعد تشغيل Next.
3. In-App يبقى يعمل.

## متغيرات البيئة (مرجع سريع)

انظر التقرير النهائي لمرحلة المراجعة لقائمة القيم وأماكنها في Firebase Console ومسار Service Account على Windows.
