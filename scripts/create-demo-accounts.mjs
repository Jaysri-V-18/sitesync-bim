import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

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
  const demoEmail = getConfigValue(fileEnv, "NEXT_PUBLIC_DEMO_MANAGER_EMAIL");
  const demoPassword = getConfigValue(
    fileEnv,
    "NEXT_PUBLIC_DEMO_MANAGER_PASSWORD"
  );

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error(
      "Error: Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
    );
    process.exitCode = 1;
    return;
  }

  if (!demoEmail || !demoPassword) {
    console.error(
      "Error: Missing NEXT_PUBLIC_DEMO_MANAGER_EMAIL or NEXT_PUBLIC_DEMO_MANAGER_PASSWORD in .env.local."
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

  console.log(`Setting up demo manager account for ${demoEmail}...`);

  const { data, error } = await supabase.auth.signUp({
    email: demoEmail,
    password: demoPassword,
    options: {
      data: {
        full_name: "Demo Manager",
      },
    },
  });

  if (error) {
    const msg = error.message || "Unknown sign-up error.";
    if (/already\s+registered|already\s+exists/i.test(msg)) {
      console.log(
        `Already exists: ${demoEmail} is already registered in Supabase Auth.`
      );
      console.log(
        "Next step: run supabase/promote-demo-manager.sql in the Supabase SQL Editor."
      );
      return;
    }

    console.error(`Error creating ${demoEmail}: ${msg}`);
    if (/confirm|email|rate\s*limit/i.test(msg)) {
      console.error(
        'Hint: In Supabase Dashboard -> Authentication -> Providers -> Email, turn OFF "Confirm email" and retry.'
      );
    }
    process.exitCode = 1;
    return;
  }

  // When email confirmation or user enumeration protection is enabled and the user already exists,
  // Supabase signUp returns a user object with an empty identities array.
  if (
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    console.log(
      `Already exists: ${demoEmail} is already registered in Supabase Auth.`
    );
    console.log(
      "Next step: run supabase/promote-demo-manager.sql in the Supabase SQL Editor."
    );
    return;
  }

  if (data.user && !data.session) {
    console.log(
      `Created ${demoEmail}, but Supabase did not issue a session because "Confirm email" is enabled.`
    );
    console.log(
      'Hint: Turn OFF "Confirm email" in Supabase Dashboard -> Authentication -> Providers -> Email (or confirm this user manually in Authentication -> Users) so the demo button can sign in without confirmation.'
    );
    console.log(
      "Then run supabase/promote-demo-manager.sql in the Supabase SQL Editor."
    );
    return;
  }

  if (data.user) {
    console.log(`Created demo manager account: ${demoEmail}.`);
    console.log(
      "Next step: run supabase/promote-demo-manager.sql in the Supabase SQL Editor."
    );
    return;
  }

  console.error(
    `Error: Unexpected response when signing up ${demoEmail}. Check your Supabase Auth settings and ensure "Confirm email" is turned off.`
  );
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(
    `Unexpected error during demo manager setup: ${err instanceof Error ? err.message : String(err)}`
  );
  process.exitCode = 1;
});
