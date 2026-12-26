"use client";

import {
  Bell,
  BookOpen,
  Handshake,
  Mail,
  Megaphone,
  MessageSquare,
  Shield,
  UserPlus,
} from "lucide-react";
import { notificationTypeLabelAr } from "@/lib/notifications/catalog";
import {
  dateGroupLabelAr as dateGroupLabelArBase,
  formatFullDateAr as formatFullDateArBase,
  formatRelativeAr as formatRelativeArBase,
} from "@/lib/notifications/datetime";
import { cn } from "@/lib/utils";

export type NotificationListItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  readAt: string | null;
  actorId: string | null;
  source: string | null;
  createdAt: string;
  sentCopy?: boolean;
  recipientName?: string | null;
};

export function formatRelativeAr(iso: string): string {
  return formatRelativeArBase(iso);
}

export function formatFullDateAr(iso: string): string {
  return formatFullDateArBase(iso);
}

export function dateGroupLabelAr(iso: string, now = new Date()): string {
  return dateGroupLabelArBase(iso, now);
}

export function NotificationTypeIcon({
  type,
  className,
}: {
  type: string;
  className?: string;
}) {
  const cls = cn("h-4 w-4 shrink-0", className);
  if (type === "DIRECT_MESSAGE") {
    return <MessageSquare className={cn(cls, "text-primary")} aria-hidden />;
  }
  if (type.startsWith("COLLABORATION")) {
    return <Handshake className={cn(cls, "text-emerald-600")} aria-hidden />;
  }
  if (type === "SYSTEM") {
    return <Shield className={cn(cls, "text-slate-500")} aria-hidden />;
  }
  if (type === "ADMIN_ANNOUNCEMENT") {
    return <Megaphone className={cn(cls, "text-primary")} aria-hidden />;
  }
  if (type === "ADMIN_PRIVATE") {
    return <Mail className={cn(cls, "text-amber-700")} aria-hidden />;
  }
  if (type === "PEER_RESEARCHER_JOINED") {
    return <UserPlus className={cn(cls, "text-primary")} aria-hidden />;
  }
  if (type === "PEER_ACTIVITY_ADDED") {
    return <BookOpen className={cn(cls, "text-emerald-700")} aria-hidden />;
  }
  if (type === "ADMIN_RESEARCHER_JOINED") {
    return <UserPlus className={cn(cls, "text-primary")} aria-hidden />;
  }
  if (type === "ADMIN_ACTIVITY_ADDED") {
    return <BookOpen className={cn(cls, "text-emerald-700")} aria-hidden />;
  }
  if (type === "ENTITY_RESEARCHER_JOINED") {
    return <UserPlus className={cn(cls, "text-primary")} aria-hidden />;
  }
  if (type === "ENTITY_ACTIVITY_ADDED") {
    return <BookOpen className={cn(cls, "text-emerald-700")} aria-hidden />;
  }
  return <Bell className={cn(cls, "text-slate-500")} aria-hidden />;
}

export function NotificationCategoryBadge({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-600">
      {notificationTypeLabelAr(type)}
    </span>
  );
}

export function isSafeInternalHref(href: string | null): href is string {
  if (!href) return false;
  if (!href.startsWith("/")) return false;
  if (href.startsWith("//")) return false;
  if (href.includes("://")) return false;
  const lower = href.toLowerCase();
  return !lower.includes("javascript:") && !lower.includes("data:");
}
