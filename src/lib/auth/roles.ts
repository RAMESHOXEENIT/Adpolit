type UserWithAppMetadata = {
  app_metadata?: Record<string, unknown> | null;
} | null | undefined;

export function isSuperadmin(user: UserWithAppMetadata): boolean {
  const metadata = user?.app_metadata;
  if (!metadata) return false;
  if (metadata.platform_role === "superadmin") return true;
  return Array.isArray(metadata.roles) && metadata.roles.includes("superadmin");
}

export function getDashboardPath(user: UserWithAppMetadata): "/admin" | "/dashboard" {
  return isSuperadmin(user) ? "/admin" : "/dashboard";
}
