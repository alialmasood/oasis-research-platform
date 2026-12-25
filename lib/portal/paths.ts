export type PortalBase = "/admin" | "/dean";

export function portalHref(adminHref: string, portalBase: PortalBase = "/admin"): string {
  if (portalBase === "/admin") return adminHref;
  return adminHref.replace(/^\/admin/, "/dean");
}
