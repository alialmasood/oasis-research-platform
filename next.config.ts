import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // رفع صور الإعلانات عبر Server Actions (حدّ المستودع 4MB قبل الضغط + هامش multipart)
  experimental: {
    serverActions: {
      bodySizeLimit: "5mb",
    },
  },
  // ابقِ Prisma خارج حزمة Webpack حتى يُحمَّل العميل المُولَّد من node_modules بعد prisma generate
  serverExternalPackages: [
    "@prisma/client",
    ".prisma/client",
    "pg",
    "@prisma/adapter-pg",
    "sharp",
  ],
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      config.externals.push("pg");
      config.externals.push("@prisma/adapter-pg");
      config.externals.push("@prisma/client");
      config.externals.push(".prisma/client");
    }
    return config;
  },
  // Add empty turbopack config to silence the warning
  turbopack: {},
  async redirects() {
    return [
      // Legacy relative logo.png requests from authenticated sections
      {
        source: "/researcher/logo.png",
        destination: "/uob-logo.png",
        permanent: false,
      },
      {
        source: "/admin/logo.png",
        destination: "/uob-logo.png",
        permanent: false,
      },
      {
        source: "/logo.png",
        destination: "/uob-logo.png",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
