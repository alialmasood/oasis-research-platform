/** أدوار يُسمح لها بتسجيل جهاز الإشعارات الإلزامي */
export function canUseMandatoryPush(roles: string[]): boolean {
  return (
    roles.includes("RESEARCHER") ||
    roles.includes("ADMIN") ||
    roles.includes("ENTITY_MANAGER")
  );
}
