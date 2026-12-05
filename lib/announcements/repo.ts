import sharp from "sharp";
import { prisma } from "@/lib/db";

export type NewsTickerDto = {
  id: string;
  title: string;
  linkUrl: string | null;
  priority: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DashboardAdDto = {
  id: string;
  title: string;
  summary: string;
  linkUrl: string | null;
  priority: number;
  isActive: boolean;
  imageUrl: string;
  createdAt: string;
  updatedAt: string;
};

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // قبل الضغط
const WEBP_QUALITY = 72;
const MAX_WIDTH = 1200;

export async function compressAdImage(buffer: Buffer): Promise<{
  data: Uint8Array;
  mime: string;
}> {
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("حجم الصورة كبير جداً (الحد 4MB قبل الضغط)");
  }
  const data = await sharp(buffer)
    .rotate()
    .resize({
      width: MAX_WIDTH,
      height: MAX_WIDTH,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
  return {
    data: Uint8Array.from(data) as Uint8Array<ArrayBuffer>,
    mime: "image/webp",
  };
}

function mapNews(row: {
  id: string;
  title: string;
  linkUrl: string | null;
  priority: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): NewsTickerDto {
  return {
    id: row.id,
    title: row.title,
    linkUrl: row.linkUrl,
    priority: row.priority,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAd(row: {
  id: string;
  title: string;
  summary: string;
  linkUrl: string | null;
  priority: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): DashboardAdDto {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    linkUrl: row.linkUrl,
    priority: row.priority,
    isActive: row.isActive,
    imageUrl: `/api/announcements/ads/${row.id}/image`,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listNewsTickerItems(opts?: {
  activeOnly?: boolean;
}): Promise<NewsTickerDto[]> {
  const rows = await prisma.newsTickerItem.findMany({
    where: opts?.activeOnly ? { isActive: true } : undefined,
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(mapNews);
}

export async function createNewsTickerItem(input: {
  title: string;
  linkUrl?: string | null;
  priority?: number;
  isActive?: boolean;
  createdBy?: string | null;
}): Promise<NewsTickerDto> {
  const title = input.title.trim();
  if (!title) throw new Error("عنوان الخبر مطلوب");
  const row = await prisma.newsTickerItem.create({
    data: {
      title,
      linkUrl: input.linkUrl?.trim() || null,
      priority: input.priority ?? 0,
      isActive: input.isActive ?? true,
      createdBy: input.createdBy ?? null,
    },
  });
  return mapNews(row);
}

export async function updateNewsTickerItem(
  id: string,
  input: {
    title?: string;
    linkUrl?: string | null;
    priority?: number;
    isActive?: boolean;
  }
): Promise<NewsTickerDto> {
  const row = await prisma.newsTickerItem.update({
    where: { id },
    data: {
      ...(input.title != null ? { title: input.title.trim() } : {}),
      ...(input.linkUrl !== undefined
        ? { linkUrl: input.linkUrl?.trim() || null }
        : {}),
      ...(input.priority != null ? { priority: input.priority } : {}),
      ...(input.isActive != null ? { isActive: input.isActive } : {}),
    },
  });
  return mapNews(row);
}

export async function deleteNewsTickerItem(id: string): Promise<void> {
  await prisma.newsTickerItem.delete({ where: { id } });
}

export async function listDashboardAds(opts?: {
  activeOnly?: boolean;
}): Promise<DashboardAdDto[]> {
  const rows = await prisma.dashboardAd.findMany({
    where: opts?.activeOnly ? { isActive: true } : undefined,
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      summary: true,
      linkUrl: true,
      priority: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return rows.map(mapAd);
}

export async function createDashboardAd(input: {
  title: string;
  summary: string;
  linkUrl?: string | null;
  priority?: number;
  isActive?: boolean;
  imageBuffer: Buffer;
  createdBy?: string | null;
}): Promise<DashboardAdDto> {
  const title = input.title.trim();
  const summary = input.summary.trim();
  if (!title) throw new Error("عنوان الإعلان مطلوب");
  if (!summary) throw new Error("ملخص الإعلان مطلوب");
  const { data, mime } = await compressAdImage(input.imageBuffer);
  const row = await prisma.dashboardAd.create({
    data: {
      title,
      summary,
      linkUrl: input.linkUrl?.trim() || null,
      priority: input.priority ?? 0,
      isActive: input.isActive ?? true,
      imageData: data as unknown as Uint8Array<ArrayBuffer>,
      imageMime: mime,
      createdBy: input.createdBy ?? null,
    },
    select: {
      id: true,
      title: true,
      summary: true,
      linkUrl: true,
      priority: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return mapAd(row);
}

export async function updateDashboardAd(
  id: string,
  input: {
    title?: string;
    summary?: string;
    linkUrl?: string | null;
    priority?: number;
    isActive?: boolean;
    imageBuffer?: Buffer;
  }
): Promise<DashboardAdDto> {
  let imagePatch: { imageData: Uint8Array; imageMime: string } | undefined;
  if (input.imageBuffer) {
    const compressed = await compressAdImage(input.imageBuffer);
    imagePatch = { imageData: compressed.data, imageMime: compressed.mime };
  }
  const row = await prisma.dashboardAd.update({
    where: { id },
    data: {
      ...(input.title != null ? { title: input.title.trim() } : {}),
      ...(input.summary != null ? { summary: input.summary.trim() } : {}),
      ...(input.linkUrl !== undefined
        ? { linkUrl: input.linkUrl?.trim() || null }
        : {}),
      ...(input.priority != null ? { priority: input.priority } : {}),
      ...(input.isActive != null ? { isActive: input.isActive } : {}),
      ...(imagePatch
        ? {
            imageData: imagePatch.imageData as unknown as Uint8Array<ArrayBuffer>,
            imageMime: imagePatch.imageMime,
          }
        : {}),
    },
    select: {
      id: true,
      title: true,
      summary: true,
      linkUrl: true,
      priority: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return mapAd(row);
}

export async function deleteDashboardAd(id: string): Promise<void> {
  await prisma.dashboardAd.delete({ where: { id } });
}

export async function getDashboardAdImage(
  id: string
): Promise<{ data: Buffer; mime: string } | null> {
  const row = await prisma.dashboardAd.findUnique({
    where: { id },
    select: { imageData: true, imageMime: true, isActive: true },
  });
  if (!row) return null;
  return { data: Buffer.from(row.imageData), mime: row.imageMime };
}
