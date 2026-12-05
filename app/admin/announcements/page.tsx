import {
  listDashboardAds,
  listNewsTickerItems,
} from "@/lib/announcements/repo";
import { AnnouncementsPageClient } from "./_components/AnnouncementsPageClient";

export default async function AdminAnnouncementsPage() {
  const [news, ads] = await Promise.all([
    listNewsTickerItems(),
    listDashboardAds(),
  ]);

  return <AnnouncementsPageClient initialNews={news} initialAds={ads} />;
}
