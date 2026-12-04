export interface UserProfileFields {
  fullName: string;
  contactPhone: string;
  timezone: string;
}

export function readProfileFields(metadata: Record<string, unknown> | null | undefined): UserProfileFields {
  return {
    fullName:
      typeof metadata?.full_name === "string"
        ? metadata.full_name
        : typeof metadata?.name === "string"
          ? metadata.name
          : "",
    contactPhone: typeof metadata?.contact_phone === "string" ? metadata.contact_phone : "",
    timezone: typeof metadata?.timezone === "string" ? metadata.timezone : "",
  };
}

export function isValidProfileEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isValidTimezone(value: string): boolean {
  if (!value) return true;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
