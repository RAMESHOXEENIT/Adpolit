import { OpenAiApiKeySettings } from "@/components/admin/openai-api-key-settings";
import { requireSuperadmin } from "@/lib/auth/guards";
import { getOpenAiApiKeyStatus } from "@/lib/ai/platform-credentials";
import { env } from "@/lib/config/env";

export default async function AdminAiSettingsPage() {
  await requireSuperadmin();
  const status = await getOpenAiApiKeyStatus();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold">AI settings</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure the platform OpenAI API key used for AI features.
        </p>
      </div>
      <OpenAiApiKeySettings
        initialStatus={status}
        activeProvider={env.ai.provider}
      />
    </div>
  );
}
