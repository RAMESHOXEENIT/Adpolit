import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const {
  NEXT_PUBLIC_SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  PLATFORM_ADMIN_EMAIL,
  PLATFORM_ADMIN_PASSWORD,
} = process.env;

if (
  !NEXT_PUBLIC_SUPABASE_URL ||
  !SUPABASE_SERVICE_ROLE_KEY ||
  !PLATFORM_ADMIN_EMAIL ||
  !PLATFORM_ADMIN_PASSWORD
) {
  console.error(
    "Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PLATFORM_ADMIN_EMAIL, and PLATFORM_ADMIN_PASSWORD in .env.local."
  );
  process.exit(1);
}

const targetEmail = PLATFORM_ADMIN_EMAIL.trim().toLowerCase();
if (!targetEmail) {
  console.error("PLATFORM_ADMIN_EMAIL must not be empty.");
  process.exit(1);
}
if (PLATFORM_ADMIN_PASSWORD.length < 12) {
  console.error("PLATFORM_ADMIN_PASSWORD must be at least 12 characters.");
  process.exit(1);
}

const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

try {
  let targetUser;
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;

    targetUser = data.users.find((user) => user.email?.toLowerCase() === targetEmail);
    if (targetUser) break;
    if (data.users.length < 100 || (data.total && page * 100 >= data.total)) break;
  }

  if (targetUser) {
    const { error } = await supabase.auth.admin.updateUserById(targetUser.id, {
      password: PLATFORM_ADMIN_PASSWORD,
      app_metadata: {
        ...targetUser.app_metadata,
        platform_role: "superadmin",
      },
    });
    if (error) throw error;
  } else {
    const { error } = await supabase.auth.admin.createUser({
      email: targetEmail,
      password: PLATFORM_ADMIN_PASSWORD,
      email_confirm: true,
      app_metadata: { platform_role: "superadmin" },
    });
    if (error) throw error;
  }

  console.log(
    `Platform superadmin account ${targetUser ? "updated" : "created"}. Sign in with the email and password configured locally.`
  );
} catch (error) {
  console.error(
    "Unable to bootstrap platform admin:",
    error instanceof Error ? error.message : "Unknown Supabase Auth error."
  );
  process.exitCode = 1;
}
