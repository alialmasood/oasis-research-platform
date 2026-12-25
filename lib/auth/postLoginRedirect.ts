/**
 * وجهة ما بعد تسجيل الدخول / إعادة فتح المنصة مع جلسة صالحة.
 * لا تقبل إلا مسارات داخلية نسبية آمنة (منع open redirect).
 */
export function isSafeInternalNextPath(path: string | null | undefined): boolean {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return false;
  if (trimmed.includes("\\") || trimmed.includes("@")) return false;
  if (trimmed.includes("://")) return false;
  // تجنب حلقات صفحة الدخول/التسجيل/الجذر
  if (trimmed === "/" || trimmed === "/login" || trimmed === "/register") {
    return false;
  }
  if (
    trimmed.startsWith("/login?") ||
    trimmed.startsWith("/register?") ||
    trimmed.startsWith("/super-admin/login")
  ) {
    return false;
  }
  return true;
}

export function defaultDashboardForRoles(roles: string[]): string {
  if (roles.includes("ADMIN")) return "/admin/dashboard";
  if (roles.includes("ENTITY_MANAGER")) return "/dean/dashboard";
  if (roles.includes("RESEARCHER")) return "/researcher/dashboard";
  return "/login";
}

export function resolvePostLoginPath(
  roles: string[],
  next?: string | null
): string {
  if (isSafeInternalNextPath(next)) return next!.trim();
  return defaultDashboardForRoles(roles);
}
