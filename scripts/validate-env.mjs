/**
 * Production deployment validation script.
 *
 * Validates that all required environment variables are set and that the
 * application can start safely. Run this before deploying to production:
 *
 *   node scripts/validate-env.mjs
 *
 * Exits with code 0 if all checks pass, code 1 if any check fails.
 */

const REQUIRED_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CREDENTIALS_ENCRYPTION_KEY",
  "NEXT_PUBLIC_APP_URL",
];

const OPTIONAL_VARS = [
  "AI_API_KEY",
  "STRIPE_PRICE_ID_PRO",
  "STRIPE_PRICE_ID_AGENCY",
  "STRIPE_CONNECT_CLIENT_ID",
  "STRIPE_CONNECT_CLIENT_SECRET",
  "RESEND_API_KEY",
  "SENDGRID_API_KEY",
  "EMAIL_API_URL",
  "EMAIL_API_KEY",
  "EMAIL_FROM",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "META_APP_ID",
  "META_APP_SECRET",
  "MICROSOFT_ADS_CLIENT_ID",
  "MICROSOFT_ADS_CLIENT_SECRET",
];

let failed = 0;

console.log("=== Production Environment Validation ===\n");

// Check Node version
const nodeVersion = process.version;
const major = Number(nodeVersion.slice(1).split(".")[0]);
if (major < 20) {
  console.error(`❌ Node.js version ${nodeVersion} is too low. Required: >=20`);
  failed++;
} else {
  console.log(`✅ Node.js ${nodeVersion}`);
}

// Check NODE_ENV
const nodeEnv = process.env.NODE_ENV ?? "development";
console.log(`📋 NODE_ENV: ${nodeEnv}`);
if (nodeEnv !== "production" && nodeEnv !== "development") {
  console.warn(`⚠️  Unusual NODE_ENV value: ${nodeEnv}`);
}

// Required variables
console.log("\n--- Required variables ---");
for (const name of REQUIRED_VARS) {
  const value = process.env[name];
  if (!value || value.trim() === "" || /placeholder/i.test(value)) {
    console.error(`❌ ${name} is missing or contains a placeholder value`);
    failed++;
  } else {
    // Mask the value for display
    const masked =
      value.length > 8 ? value.slice(0, 4) + "…" + value.slice(-4) : value;
    console.log(`✅ ${name}=${masked}`);
  }
}

// Optional variables
console.log("\n--- Optional variables ---");
for (const name of OPTIONAL_VARS) {
  const value = process.env[name];
  if (!value || value.trim() === "" || /placeholder/i.test(value)) {
    console.log(`⚪ ${name} not set (optional)`);
  } else {
    const masked =
      value.length > 8 ? value.slice(0, 4) + "…" + value.slice(-4) : value;
    console.log(`✅ ${name}=${masked}`);
  }
}

// Validate NEXT_PUBLIC_APP_URL is HTTPS in production
if (nodeEnv === "production") {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      const url = new URL(appUrl);
      if (url.protocol !== "https:") {
        console.error(
          `❌ NEXT_PUBLIC_APP_URL must use HTTPS in production (got ${appUrl})`
        );
        failed++;
      } else {
        console.log(`✅ NEXT_PUBLIC_APP_URL is HTTPS: ${appUrl}`);
      }
    } catch {
      console.error(`❌ NEXT_PUBLIC_APP_URL is not a valid URL: ${appUrl}`);
      failed++;
    }
  }
}

// Validate CREDENTIALS_ENCRYPTION_KEY length
const encKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
if (encKey && encKey.trim().length < 32) {
  console.warn(
    `⚠️  CREDENTIALS_ENCRYPTION_KEY is ${encKey.trim().length} characters. Recommend 32+ bytes (64 hex chars).`
  );
}

console.log(`\n=== Result: ${failed === 0 ? "ALL CHECKS PASSED" : failed + " CHECK(S) FAILED"} ===`);

process.exit(failed > 0 ? 1 : 0);
