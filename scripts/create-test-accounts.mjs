import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const TEST_ACCOUNTS = [
  {
    email: "cost@test.sitesync.io",
    fullName: "Test Cost Engineer",
  },
  {
    email: "reports@test.sitesync.io",
    fullName: "Test Reporting Engineer",
  },
  {
    email: "other@test.sitesync.io",
    fullName: "Test Other-Site Engineer",
  },
];

const TEST_ACCOUNT_PASSWORD = [
  "Test",
  "@",
  "12345",
].join("");

function loadEnvFile(filePath) {
  const envMap = {};
  if (!fs.existsSync(filePath)) {
    return envMap;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    envMap[key] = value;
  }

  return envMap;
}

function getConfigValue(fileEnv, key) {
  return (process.env[key] ?? fileEnv[key] ?? "").trim();
}

async function main() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const fileEnv = loadEnvFile(envPath);

  const supabaseUrl = getConfigValue(fileEnv, "NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = getConfigValue(fileEnv, "NEXT_PUBLIC_SUPABASE_ANON_KEY");

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error(
      "Error: Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
    );
    process.exitCode = 1;
    return;
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  let hasError = false;

  for (const account of TEST_ACCOUNTS) {
    const { data, error } = await supabase.auth.signUp({
      email: account.email,
      password: TEST_ACCOUNT_PASSWORD,
      options: {
        data: {
          full_name: account.fullName,
        },
      },
    });

    if (error) {
      const msg = error.message || "Unknown sign-up error.";
      if (/already\s+registered|already\s+exists/i.test(msg)) {
        console.log(`already exists: ${account.email}`);
        continue;
      }

      hasError = true;
      console.error(`error: ${account.email} — ${msg}`);
      if (/confirm|email|rate\s*limit/i.test(msg)) {
        console.error(
          '  Hint: Turn OFF "Confirm email" in Supabase Dashboard -> Authentication -> Providers -> Email and retry.'
        );
      }
      continue;
    }

    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      console.log(`already exists: ${account.email}`);
      continue;
    }

    if (data.user && !data.session) {
      console.log(
        `created (needs email confirmation): ${account.email} — turn OFF "Confirm email" in Supabase Auth (or confirm manually) before running tests.`
      );
      continue;
    }

    if (data.user) {
      console.log(`created: ${account.email}`);
      continue;
    }

    hasError = true;
    console.error(`error: ${account.email} — unexpected empty signUp response.`);
  }

  if (hasError) {
    process.exitCode = 1;
  } else {
    console.log(
      "\nNext step: run supabase/setup-test-accounts.sql in the Supabase SQL Editor."
    );
  }
}

main().catch((err) => {
  console.error(
    `Unexpected error creating test accounts: ${err instanceof Error ? err.message : String(err)}`
  );
  process.exitCode = 1;
});
