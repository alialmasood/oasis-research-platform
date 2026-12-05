# نظام الإشعارات الداخلي — Phase 1 + Phase 2A

واحة الباحث · جامعة البصرة

## Architecture

المرحلة الحالية توفّر **In-App Notifications** فقط:

1. مصادر أحداث مصرّح بها (رسائل مباشرة، تعاون علمي، نظام).
2. خدمة مركزية على الخادم `lib/notifications`.
3. تخزين صف لكل مستلم في جدول `notifications`.
4. واجهات API مصادقة للقراءة وتعليم القراءة والإحصاءات.
5. جرس إشعارات مشترك + **مركز إشعارات كامل** للباحث والإدارة.

لا يوجد Firebase / Web Push / أجهزة / تفضيلات / إرسال جماعي عام في هذه المرحلة.

```text
Business producers → NotificationService → PostgreSQL
                              ↓
              Authenticated APIs → NotificationBell
                              ↓
                     NotificationCenter pages
```

### Phase 2A — Notification Center

صفحات شخصية (صندوق وارد فقط، ليست لوحة إرسال):

- `/researcher/notifications`
- `/admin/notifications`

مكوّن مشترك: `components/notifications/NotificationCenter.tsx`

المزامنة مع الجرس عبر `requestNotificationRefresh()` / حدث `oasis:notifications-refresh`.

## Database model

الحقول الأصلية محفوظة للتوافق الخلفي:

- `id`, `user_id`, `type`, `title`, `body`, `link`, `is_read`, `created_at`

حقول Phase 1B:

- `actor_id` (nullable, FK → users, ON DELETE SET NULL)
- `read_at` (nullable)
- `dedupe_key` (nullable unique)
- `source` (nullable text)
- `metadata` (nullable jsonb)

فهارس الحالية:

- `notifications_user_id_created_at_id_idx`
- `notifications_user_id_is_read_created_at_id_idx`
- `notifications_dedupe_key_key`

### فهارس مقترحة لاحقًا (تتطلب موافقة قبل Migration)

للبحث المتكرر حسب النوع:

```text
CREATE INDEX CONCURRENTLY notifications_user_id_type_created_at_id_idx
  ON notifications (user_id, type, created_at DESC, id DESC);
```

للبحث النصي الثقيل لاحقًا يمكن دراسة `pg_trgm` — **غير منفّذ في 2A**.

## Migration strategy

Migration رسمية:

`prisma/migrations/014_notification_foundation/migration.sql`

**ممنوع:** `migrate reset`, `db push`, تشغيل `migrate dev` على قاعدة التطوير ذات الانحراف التاريخي دون خطة، وأي اتصال إنتاج.

## Service contracts

المسار: `lib/notifications/`

- `createNotification` / `createNotifications`
- `listNotifications` (فلاتر مركز الإشعارات + توافق الجرس)
- `getUnreadCount`
- `getNotificationStats`
- `markAsRead` / `markAllAsRead`
- `markDirectMessageNotificationsRead`
- `catalog` — أنواع معروفة وتسميات عربية

قواعد مهمة:

- تنفيذ خادم فقط لإنشاء الإشعارات
- لا هوية مرسل من العميل
- Idempotency عبر `dedupeKey`
- روابط داخلية فقط (`sanitizeInternalLink`)
- لا اختلاق `readAt` تاريخي للسجلات القديمة

صيغة منع التكرار:

```text
EVENT_TYPE:<eventId>:<recipientId>
```

## Known notification types

| type | التسمية العربية |
|---|---|
| `DIRECT_MESSAGE` | رسالة مباشرة |
| `COLLABORATION_JOIN_REQUESTED` | طلب انضمام |
| `COLLABORATION_JOIN_APPROVED` | قبول انضمام |
| `COLLABORATION_JOIN_REJECTED` | رفض انضمام |
| `COLLABORATION_PROJECT_PUBLISHED` | فرصة تعاون |
| `SYSTEM` | نظام |

أي نوع غير معروف يُعرض بملصق احتياطي آمن: «إشعار».

## API contracts

| Method | Path | Auth | ملاحظات |
|---|---|---|---|
| GET | `/api/notifications` | session | limit 1–50 (default 20), cursor, unreadOnly, readState, type, q, from, to |
| GET | `/api/notifications/stats` | session | `{ total, unread, read }` لإحصاءات المستخدم الحالي فقط |
| GET | `/api/notifications/unread-count` | session | `{ count }` — متوافق مع الجرس |
| PATCH | `/api/notifications/[id]/read` | session + Origin | 404 للمفقود/غير المملوك |
| PATCH | `/api/notifications/read-all` | session + Origin | `{ updated }` |

### توافق الجرس

`GET /api/notifications?limit=10` و`unreadOnly=true` يبقيان يعملان دون كسر.

### فلاتر القائمة

- `readState=all|unread|read` (عند `unreadOnly=true` يُفرض غير المقروء للتوافق)
- `type` من الأنواع المعروفة فقط
- `q` بحث في `title` و`body` (1–100 حرف، insensitive)
- `from` / `to` بصيغة `YYYY-MM-DD` كأيام تقويم **Asia/Baghdad** (التخزين يبقى timestamptz/UTC)
- عرض الوقت النسبي والكامل وتجميع اليوم/أمس حسب `Asia/Baghdad`
- مؤشر cursor ثابت على `(createdAt, id)`

### مزامنة المركز أثناء الفتح (Phase 2A.1)

- Polling خفيف للإحصاءات كل 30 ثانية أثناء فتح المركز
- إعادة جلب الصفحة الأولى فقط عند تغيّر الإحصاءات أو حدث `oasis:notifications-refresh`
- لا يوجد polling لكامل التاريخ

- المالك دائمًا من `getSessionUser().id`
- `Cache-Control: no-store`
- لا تُعاد `dedupeKey` / `metadata` في الاستجابة العامة
- لا يوجد `POST /api/notifications`

## Security model

- مصادقة جلسة حالية
- عزل Cross-user عبر فلترة `userId`
- مركز الإدارة صندوق شخصي للمسؤول — لا يقرأ إشعارات المستخدمين الآخرين
- CSRF خفيف على PATCH عبر Origin/Referer
- منع XSS عبر نص React العادي
- تنقية الروابط الداخلية
- cursors غير قابلة للتلاعب خارج نطاق المستخدم لأن الاستعلام مقيّد بـ `userId`

## Search / filter / pagination (Center)

- Debounce بحث ≈ 350ms على الواجهة
- إعادة ضبط الصفحة عند تغيّر الفلاتر
- `تحميل المزيد` يلحق النتائج بدون تكرار `id`
- تجميع بصري: اليوم / أمس / تواريخ سابقة
- حالات: تحميل، فراغ، لا نتائج، خطأ شبكة، نهاية القائمة، جلسة منتهية

## Bell synchronization

- رابط تذييل الجرس: «عرض جميع الإشعارات»
  - باحث → `/researcher/notifications`
  - إدارة → `/admin/notifications`
- `inboxHref` يُمرَّر من الهيدر الموثوق حسب التخطيط
- تعليم كمقروء من المركز أو الجرس يطلق `requestNotificationRefresh()`
- عداد الجرس يستمع للحدث + polling كل 30 ثانية
- المركز يعيد جلب الإحصاءات والقائمة الحالية بنفس الفلاتر عند الحدث

## Sidebar

- باحث: عنصر «الإشعارات» ضمن أدوات الباحث (+ الجوال)
- إدارة: عنصر «الإشعارات» ضمن القائمة الرئيسية

## Existing event producers

### Messaging — `lib/communicationRepo.ts`

- `DIRECT_MESSAGE` / `source = MESSAGING`

### Collaboration

- نشر مشروع: `COLLABORATION_PROJECT_PUBLISHED`
- طلب انضمام: `COLLABORATION_JOIN_REQUESTED` → مالك/قادة
- قبول: `COLLABORATION_JOIN_APPROVED` → مقدّم الطلب
- رفض: `COLLABORATION_JOIN_REJECTED` → مقدّم الطلب

**سياسة الفشل:** نجاح العملية التجارية لا يُلغى عند فشل الإشعار.

## Polling strategy

في `NotificationBell`:

- تحديث العداد كل 30 ثانية
- تحديث عند التركيز / الظهور / الحدث المخصص
- عند فتح القائمة: أحدث 10
- إيقاف عند 401
- Abort للطلبات المعلقة

لا WebSocket / SSE / Redis في هذه المرحلة.

## Local testing instructions

```powershell
npx tsx --test lib/notifications/notifications.unit.test.ts lib/notifications/http.unit.test.ts
npx tsx --test --test-concurrency=1 lib/notifications/notifications.integration.test.ts
npm run test:notifications
npm run typecheck
npm run build
```

### يدويًا

1. سجّل دخول باحث → `/researcher/notifications`
2. تحقق من الإحصاءات الثلاث وتوافقها مع الجرس
3. صفِّ غير المقروء / النوع / التاريخ وابحث بالعربية
4. علّم واحدًا كمقروء وتأكد من تحديث الجرس
5. علّم الكل وتحقق من المزامنة
6. كرّر لمسار `/admin/notifications` بحساب إداري (صندوقه الشخصي فقط)

## Known limitations

- لا تفضيلات قنوات
- لا إرسال جماعي إداري / لا لوحة إدارة إشعارات للآخرين
- لا حذف إشعارات من الواجهة
- لا إشعارات لـ Super Admin (هويته خارج جدول `User`)
- البحث النصي يعتمد `ILIKE` وقد يبطؤ مع الحجم الكبير دون فهرس نصي
- الإشعارات القديمة قبل Phase 1B بلا `metadata`/`dedupeKey`/`source`
- `DirectMessage.readAt` منفصل عن `Notification.isRead`

## Phase 4 — Firebase Web Push (activation foundation)

راجع `docs/FIREBASE_PUSH_ACTIVATION.md`.

- جدول `push_devices` لتسجيل FCM لكل جهاز
- بوابة تفعيل إلزامية للباحث/الإدارة عند `FIREBASE_PUSH_ENABLED=true` و`FIREBASE_PUSH_REQUIRED=true`
- الافتراضي الآمن: كلا العلمين `false` حتى اختبار التوصيل الحقيقي
- الإشعارات الداخلية In-App تبقى مستقلة عن نجاح/فشل Push

## Production deployment prerequisites

1. Backup إنتاجي
2. Discovery يؤكد وجود/غياب `notifications` وتوافق الأعمدة
3. `prisma migrate deploy` فقط
4. `prisma generate` + نشر التطبيق
5. Smoke على الجرس ومركز الإشعارات وAPI بعد النشر

## Rollback strategy

- كود: إخفاء روابط المركز مع الإبقاء على الجرس/API
- قاعدة البيانات: لا تغييرات migration في 2A
- تجنّب `migrate reset`
