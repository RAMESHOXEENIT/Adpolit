import { requireOrg } from "@/lib/auth/guards";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AI_TOOLS } from "@/lib/ai/tools";

/** Module 34 — Settings → AI Preferences (tool whitelist transparency). */
export default async function AiSettingsPage() {
  await requireOrg();

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>AI preferences</CardTitle>
          <CardDescription>
            The AI analyzes and recommends. It never changes budgets, campaigns, bids, or ads.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span>Evidence-based answers only</span>
            <Badge variant="success">enforced</Badge>
          </div>
          <div className="flex items-center justify-between">
            <span>State confidence (High / Medium / Low)</span>
            <Badge variant="success">enforced</Badge>
          </div>
          <div className="flex items-center justify-between">
            <span>Automatic advertising changes</span>
            <Badge variant="secondary">disabled by design</Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data the AI may read</CardTitle>
          <CardDescription>Whitelisted, read-only, organization-scoped tools</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {AI_TOOLS.map((t) => (
            <Badge key={t.name} variant="outline" className="font-mono">
              {t.name}
            </Badge>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
