import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSuperadmin } from "@/lib/auth/guards";
import environmentVariables from "@/lib/config/environment-variables.json";

const variableGroups = [
  { title: "Required for deployment", names: environmentVariables.required, required: true },
  { title: "Optional integrations", names: environmentVariables.optional, required: false },
];

function isConfigured(name: string): boolean {
  const value = process.env[name];
  return Boolean(value && value.trim() && !/placeholder/i.test(value));
}

export default async function AdminSettingsPage() {
  await requireSuperadmin();

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Deployment settings</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Check which deployment environment variables are present. Secret values are never displayed.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Environment variables</CardTitle>
          <CardDescription>
            Add or update these in Vercel under Project Settings → Environment Variables, then redeploy.
            NEXT_PUBLIC variables are included in the build and require a new deployment after changes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {variableGroups.map((group) => (
            <section key={group.title}>
              <h3 className="mb-2 text-sm font-semibold">{group.title}</h3>
              <div className="divide-y rounded-xl border">
                {group.names.map((name) => {
                  const configured = isConfigured(name);
                  return (
                    <div
                      key={name}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <code className="text-xs sm:text-sm">{name}</code>
                      <Badge
                        className="w-fit shrink-0"
                        variant={configured ? "success" : group.required ? "warning" : "outline"}
                      >
                        {configured ? "Configured" : group.required ? "Missing" : "Not set"}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Configure supported credentials</CardTitle>
          <CardDescription>
            Some platform credentials can be managed from these secure settings instead of environment variables.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4 text-sm">
          <Link className="underline underline-offset-4" href="/admin/ai">
            AI provider key
          </Link>
          <Link className="underline underline-offset-4" href="/admin/billing">
            Payment gateway credentials
          </Link>
          <a
            className="underline underline-offset-4"
            href="https://vercel.com/dashboard"
            target="_blank"
            rel="noreferrer"
          >
            Open Vercel dashboard
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
