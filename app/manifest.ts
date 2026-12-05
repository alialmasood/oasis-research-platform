import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "واحة الباحث — جامعة البصرة",
    short_name: "واحة الباحث",
    description:
      "منصة البحث العلمي لجامعة البصرة — واحة الباحث. إدارة النشاط الأكاديمي والسيرة الذاتية للباحثين.",
    // الجذر يعيد توجيه الجلسة الصالحة للوحة التحكم (إغلاق PWA ≠ تسجيل خروج)
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait-primary",
    background_color: "#0f2744",
    theme_color: "#0f2744",
    lang: "ar",
    dir: "rtl",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
