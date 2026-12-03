import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { rmSync, existsSync } from "node:fs";

const require = createRequire(import.meta.url);
const port = process.argv[2] ?? "3000";
const portNumber = Number(port);

if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
  console.error(`Invalid development server port: ${port}`);
  process.exit(1);
}

// ── Auto-clear Next.js build cache before restart ──────────────────────
// Deleting the port-specific dist dir ensures a fresh compile on every
// `npm run dev` restart, preventing stale HTML/JS from causing hydration
// mismatches or serving outdated client code.
const distDir = process.env.NEXT_DIST_DIR ?? `.next-dev-${portNumber}`;
if (existsSync(distDir)) {
  try {
    rmSync(distDir, { recursive: true, force: true });
    console.log(`[dev] Cleared build cache: ${distDir}`);
  } catch (err) {
    console.warn(`[dev] Could not clear build cache ${distDir}: ${err.message}`);
  }
}

const child = spawn(
  process.execPath,
  [require.resolve("next/dist/bin/next"), "dev", "--port", String(portNumber)],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(portNumber),
      NEXT_DIST_DIR: process.env.NEXT_DIST_DIR ?? `.next-dev-${portNumber}`,
    },
  }
);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("error", (error) => {
  console.error(`Unable to start the Next.js development server: ${error.message}`);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  process.exitCode = signal ? 1 : code ?? 1;
});
