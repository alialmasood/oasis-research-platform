import { FeedbackHost } from "@/components/ui/feedback";
import type { Metadata, Viewport } from "next";
import { Cairo, Inter } from "next/font/google";
import { PwaProvider } from "@/components/pwa/PwaProvider";
import { ViewportOrientationSync } from "@/components/layout/ViewportOrientationSync";
import "./globals.css";

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  process.env.NEXTAUTH_URL?.replace(/\/$/, "") ||
  "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "منصة البحث العلمي - جامعة البصرة",
    template: "%s | منصة البحث العلمي",
  },
  description:
    "واحة الباحث — منصة البحث العلمي لجامعة البصرة. صمّمها وبنىها من الصفر علي حسين مزهر المسعود (Ali Hussein Mezher Almasood).",
  authors: [
    { name: "علي حسين مزهر المسعود" },
    { name: "Ali Hussein Mezher Almasood" },
  ],
  creator: "Ali Hussein Mezher Almasood",
  applicationName: "واحة الباحث",
  appleWebApp: {
    capable: true,
    title: "واحة الباحث",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/ooiissiiss.png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  robots: {
    index: true,
    follow: true,
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f2744" },
    { media: "(prefers-color-scheme: dark)", color: "#0f2744" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body
        className={`${cairo.variable} ${inter.variable} font-sans antialiased overflow-y-scroll`}
        style={{ scrollbarGutter: "stable" }}
      >
        <PwaProvider>
          <ViewportOrientationSync />
          {children}
        </PwaProvider>
        <FeedbackHost />
      </body>
    </html>
  );
}
