import Link from "next/link";
import { requireOrg } from "@/lib/auth/guards";
import { SETTINGS_NAV } from "@/lib/config/features";
import { Badge } from "@/components/ui/badge";

/** Module 34 — Settings shell with section navigation (Module 33 role-gated). */
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireOrg();

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        {SETTINGS_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-accent"
          >
            {item.label}
            {item.minRole && (
              <Badge variant="outline" className="ml-2">
                {item.minRole}+
              </Badge>
            )}
          </Link>
        ))}
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
