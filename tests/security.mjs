import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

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

function getRequired(sources, key, label) {
  for (const src of sources) {
    const val = (src[key] ?? "").trim();
    if (val) return val;
  }
  throw new Error(`Missing required config ${key} (${label}).`);
}

function makeAnonClient(supabaseUrl, anonKey) {
  return createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function signInAccount(supabaseUrl, anonKey, email, password, roleLabel) {
  const client = makeAnonClient(supabaseUrl, anonKey);
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    throw new Error(
      `Failed to sign in ${roleLabel} (${email}): ${error?.message ?? "No user returned"}`
    );
  }

  const { data: profile, error: profileErr } = await client
    .from("profiles")
    .select(
      "id, email, full_name, role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress"
    )
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileErr || !profile) {
    throw new Error(
      `Could not load profile for ${roleLabel} (${email}): ${profileErr?.message ?? "Missing profile"}`
    );
  }

  return { client, user: data.user, profile };
}

function sumApproved(entries) {
  return Math.round(
    entries
      .filter((e) => !e.status || e.status === "approved")
      .reduce((acc, e) => acc + Number(e.amount ?? 0), 0) * 100
  ) / 100;
}

function formatSummaryTable(results) {
  const col1 = Math.max(
    "Test Name".length,
    ...results.map((r) => r.name.length)
  );
  const col2 = Math.max("Expected".length, ...results.map((r) => r.expected.length));
  const col3 = 6;

  const sep = `+-${"-".repeat(col1)}-+-${"-".repeat(col2)}-+-${"-".repeat(col3)}-+`;
  console.log("");
  console.log(sep);
  console.log(
    `| ${"Test Name".padEnd(col1)} | ${"Expected".padEnd(col2)} | ${"Result".padEnd(col3)} |`
  );
  console.log(sep);

  for (const r of results) {
    console.log(
      `| ${r.name.padEnd(col1)} | ${r.expected.padEnd(col2)} | ${r.result.padEnd(col3)} |`
    );
  }
  console.log(sep);

  const passed = results.filter((r) => r.result === "PASS").length;
  const failed = results.length - passed;
  console.log(
    `\nSummary: ${passed} passed, ${failed} failed, ${results.length} total.`
  );

  if (failed > 0) {
    console.log("\nFailure Details:");
    for (const r of results.filter((x) => x.result === "FAIL")) {
      console.log(`- ${r.name}: ${r.detail}`);
    }
  }
}

async function main() {
  const rootDir = process.cwd();
  const localEnv = loadEnvFile(path.resolve(rootDir, ".env.local"));
  const testEnv = loadEnvFile(path.resolve(rootDir, "tests", ".env.test"));

  const supabaseUrl = getRequired(
    [process.env, localEnv],
    "NEXT_PUBLIC_SUPABASE_URL",
    ".env.local"
  );
  const anonKey = getRequired(
    [process.env, localEnv],
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ".env.local"
  );

  const creds = {
    manager: {
      email: getRequired([process.env, testEnv], "TEST_MANAGER_EMAIL", "tests/.env.test"),
      password: getRequired([process.env, testEnv], "TEST_MANAGER_PASSWORD", "tests/.env.test"),
    },
    demoManager: {
      email: getRequired([process.env, testEnv], "TEST_DEMO_MANAGER_EMAIL", "tests/.env.test"),
      password: getRequired([process.env, testEnv], "TEST_DEMO_MANAGER_PASSWORD", "tests/.env.test"),
    },
    viewEng: {
      email: getRequired([process.env, testEnv], "TEST_VIEW_ENGINEER_EMAIL", "tests/.env.test"),
      password: getRequired([process.env, testEnv], "TEST_VIEW_ENGINEER_PASSWORD", "tests/.env.test"),
    },
    costEng: {
      email: getRequired([process.env, testEnv], "TEST_COST_ENGINEER_EMAIL", "tests/.env.test"),
      password: getRequired([process.env, testEnv], "TEST_COST_ENGINEER_PASSWORD", "tests/.env.test"),
    },
    reportEng: {
      email: getRequired([process.env, testEnv], "TEST_REPORTING_ENGINEER_EMAIL", "tests/.env.test"),
      password: getRequired([process.env, testEnv], "TEST_REPORTING_ENGINEER_PASSWORD", "tests/.env.test"),
    },
    otherEng: {
      email: getRequired([process.env, testEnv], "TEST_OTHER_SITE_ENGINEER_EMAIL", "tests/.env.test"),
      password: getRequired([process.env, testEnv], "TEST_OTHER_SITE_ENGINEER_PASSWORD", "tests/.env.test"),
    },
  };

  console.log("Signing in test accounts (using public anon key only)...");
  const [manager, demoManager, viewEng, costEng, reportEng, otherEng] =
    await Promise.all([
      signInAccount(supabaseUrl, anonKey, creds.manager.email, creds.manager.password, "Manager"),
      signInAccount(supabaseUrl, anonKey, creds.demoManager.email, creds.demoManager.password, "Demo Manager"),
      signInAccount(supabaseUrl, anonKey, creds.viewEng.email, creds.viewEng.password, "View-Only Engineer"),
      signInAccount(supabaseUrl, anonKey, creds.costEng.email, creds.costEng.password, "Cost-Only Engineer"),
      signInAccount(supabaseUrl, anonKey, creds.reportEng.email, creds.reportEng.password, "Reporting-Only Engineer"),
      signInAccount(supabaseUrl, anonKey, creds.otherEng.email, creds.otherEng.password, "Other-Site Engineer"),
    ]);

  // Verify account roles, site assignments, and permission flags before testing
  if (manager.profile.role !== "manager") {
    throw new Error(`TEST_MANAGER_EMAIL must have role 'manager' (got '${manager.profile.role}').`);
  }
  if (demoManager.profile.role !== "demo_manager") {
    throw new Error(`TEST_DEMO_MANAGER_EMAIL must have role 'demo_manager' (got '${demoManager.profile.role}').`);
  }

  const siteAId = costEng.profile.assigned_site_id;
  const siteBId = otherEng.profile.assigned_site_id;
  if (!siteAId || !siteBId || siteAId === siteBId) {
    throw new Error(
      "Engineers must be assigned cleanly: Cost/View/Reporting engineers on Site A, and Other-Site engineer on a different Site B."
    );
  }
  if (
    viewEng.profile.assigned_site_id !== siteAId ||
    reportEng.profile.assigned_site_id !== siteAId
  ) {
    throw new Error(
      "View-only, Cost-only, and Reporting-only test engineers must all be assigned to the same site (Site A)."
    );
  }
  if (
    viewEng.profile.can_manage_costs ||
    viewEng.profile.can_submit_reports ||
    viewEng.profile.can_manage_daily_log ||
    viewEng.profile.can_upload_files ||
    viewEng.profile.can_manage_issues ||
    viewEng.profile.can_update_progress
  ) {
    throw new Error("TEST_VIEW_ENGINEER_EMAIL must have all 6 permission flags set to false.");
  }
  if (
    !costEng.profile.can_manage_costs ||
    costEng.profile.can_submit_reports ||
    costEng.profile.can_manage_daily_log ||
    costEng.profile.can_upload_files ||
    costEng.profile.can_manage_issues ||
    costEng.profile.can_update_progress
  ) {
    throw new Error("TEST_COST_ENGINEER_EMAIL must have ONLY can_manage_costs = true.");
  }
  if (
    !reportEng.profile.can_submit_reports ||
    reportEng.profile.can_manage_costs
  ) {
    throw new Error(
      "TEST_REPORTING_ENGINEER_EMAIL must have can_submit_reports = true and can_manage_costs = false."
    );
  }

  const results = [];
  const cleanup = {
    costIds: [],
    taskIds: [],
    issueIds: [],
    updateIds: [],
    siteIds: [],
    storageObjects: [],
    restoreAppSettings: null,
  };

  async function expectRejectedWrite(name, run, onUnexpectedRow) {
    try {
      const res = await run();
      const affected = Array.isArray(res?.data) ? res.data : res?.data ? [res.data] : [];
      if (res?.error || affected.length === 0) {
        results.push({ name, expected: "REJECTED", result: "PASS", detail: "" });
      } else {
        if (onUnexpectedRow) {
          for (const row of affected) onUnexpectedRow(row);
        }
        results.push({
          name,
          expected: "REJECTED",
          result: "FAIL",
          detail: `Operation unexpectedly succeeded (${affected.length} row(s) affected).`,
        });
      }
    } catch {
      results.push({ name, expected: "REJECTED", result: "PASS", detail: "" });
    }
  }

  async function expectRejectedRead(name, run) {
    try {
      const res = await run();
      const rows = Array.isArray(res?.data) ? res.data : res?.data ? [res.data] : [];
      if (res?.error || rows.length === 0) {
        results.push({ name, expected: "REJECTED", result: "PASS", detail: "" });
      } else {
        results.push({
          name,
          expected: "REJECTED",
          result: "FAIL",
          detail: `Unexpectedly read ${rows.length} row(s).`,
        });
      }
    } catch {
      results.push({ name, expected: "REJECTED", result: "PASS", detail: "" });
    }
  }

  async function expectRejectedStorage(name, run, onUnexpectedUpload) {
    try {
      const res = await run();
      if (res?.error) {
        results.push({ name, expected: "REJECTED", result: "PASS", detail: "" });
      } else {
        if (onUnexpectedUpload) onUnexpectedUpload();
        results.push({
          name,
          expected: "REJECTED",
          result: "FAIL",
          detail: "Storage operation succeeded when it should have been blocked.",
        });
      }
    } catch {
      results.push({ name, expected: "REJECTED", result: "PASS", detail: "" });
    }
  }

  async function expectAllowed(name, run) {
    try {
      const out = await run();
      if (out?.ok) {
        results.push({ name, expected: "ALLOWED", result: "PASS", detail: "" });
      } else {
        results.push({
          name,
          expected: "ALLOWED",
          result: "FAIL",
          detail: out?.detail ?? "Returned false / empty result.",
        });
      }
    } catch (err) {
      results.push({
        name,
        expected: "ALLOWED",
        result: "FAIL",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const runTag = crypto.randomUUID().slice(0, 8);
  const todayIso = new Date().toISOString().slice(0, 10);
  const anonClient = makeAnonClient(supabaseUrl, anonKey);

  try {
    // -----------------------------------------------------------------------
    // 0. Seed controlled [SECURITY-TEST] fixtures using Manager
    // -----------------------------------------------------------------------
    const { data: mgrCost, error: mgrCostErr } = await manager.client
      .from("cost_entries")
      .insert({
        site_id: siteAId,
        work_date: todayIso,
        category: "other",
        description: `[SECURITY-TEST] ${runTag} Manager seed cost`,
        amount: 1000,
        created_by: manager.user.id,
      })
      .select("id, status, amount")
      .single();
    if (mgrCostErr || !mgrCost) {
      throw new Error(`Setup failed (mgr cost): ${mgrCostErr?.message}`);
    }
    cleanup.costIds.push(mgrCost.id);

    const { data: mgrTask, error: mgrTaskErr } = await manager.client
      .from("daily_tasks")
      .insert({
        site_id: siteAId,
        work_date: todayIso,
        task_title: `[SECURITY-TEST] ${runTag} Manager seed task`,
        status: "completed",
        created_by: manager.user.id,
      })
      .select("id")
      .single();
    if (mgrTaskErr || !mgrTask) {
      throw new Error(`Setup failed (mgr task): ${mgrTaskErr?.message}`);
    }
    cleanup.taskIds.push(mgrTask.id);

    const { data: mgrIssue, error: mgrIssueErr } = await manager.client
      .from("issues")
      .insert({
        site_id: siteAId,
        title: `[SECURITY-TEST] ${runTag} Manager seed issue`,
        severity: "low",
        status: "open",
        created_by: manager.user.id,
      })
      .select("id")
      .single();
    if (mgrIssueErr || !mgrIssue) {
      throw new Error(`Setup failed (mgr issue): ${mgrIssueErr?.message}`);
    }
    cleanup.issueIds.push(mgrIssue.id);

    const { data: mgrUpdate, error: mgrUpdateErr } = await manager.client
      .from("site_updates")
      .insert({
        site_id: siteAId,
        author_id: manager.user.id,
        type: "document",
        title: `[SECURITY-TEST] ${runTag} Manager seed update`,
      })
      .select("id")
      .single();
    if (mgrUpdateErr || !mgrUpdate) {
      throw new Error(`Setup failed (mgr update): ${mgrUpdateErr?.message}`);
    }
    cleanup.updateIds.push(mgrUpdate.id);

    const { data: siteBCost } = await manager.client
      .from("cost_entries")
      .insert({
        site_id: siteBId,
        work_date: todayIso,
        category: "other",
        description: `[SECURITY-TEST] ${runTag} Site B cost`,
        amount: 500,
        created_by: manager.user.id,
      })
      .select("id")
      .single();
    if (siteBCost) cleanup.costIds.push(siteBCost.id);

    const { data: disposableSite, error: dispSiteErr } = await manager.client
      .from("sites")
      .insert({
        name: `[SECURITY-TEST] ${runTag} Temp Site`,
        location: "Chennai",
        client: "Test Client",
        status: "planning",
        progress_percent: 10,
        budget: 50000,
      })
      .select("id")
      .single();
    if (dispSiteErr || !disposableSite) {
      throw new Error(`Setup failed (temp site): ${dispSiteErr?.message}`);
    }
    cleanup.siteIds.push(disposableSite.id);

    // -----------------------------------------------------------------------
    // 1. DEMO MANAGER WRITE BLOCKS
    // -----------------------------------------------------------------------
    await expectRejectedWrite(
      "demo_manager: INSERT sites",
      () =>
        demoManager.client
          .from("sites")
          .insert({ name: `[SECURITY-TEST] ${runTag} Bad Site`, location: "X", client: "Y" })
          .select("id"),
      (row) => cleanup.siteIds.push(row.id)
    );
    await expectRejectedWrite("demo_manager: UPDATE sites", () =>
      demoManager.client
        .from("sites")
        .update({ progress_percent: 99 })
        .eq("id", disposableSite.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: DELETE sites", () =>
      demoManager.client
        .from("sites")
        .delete()
        .eq("id", disposableSite.id)
        .select("id")
    );

    await expectRejectedWrite(
      "demo_manager: INSERT cost_entries",
      () =>
        demoManager.client
          .from("cost_entries")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            category: "other",
            description: `[SECURITY-TEST] ${runTag} DM cost`,
            amount: 100,
            created_by: demoManager.user.id,
          })
          .select("id"),
      (row) => cleanup.costIds.push(row.id)
    );
    await expectRejectedWrite("demo_manager: UPDATE cost_entries", () =>
      demoManager.client
        .from("cost_entries")
        .update({ description: "[SECURITY-TEST] Tampered" })
        .eq("id", mgrCost.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: DELETE cost_entries", () =>
      demoManager.client
        .from("cost_entries")
        .delete()
        .eq("id", mgrCost.id)
        .select("id")
    );

    await expectRejectedWrite(
      "demo_manager: INSERT daily_tasks",
      () =>
        demoManager.client
          .from("daily_tasks")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            task_title: `[SECURITY-TEST] ${runTag} DM task`,
            status: "completed",
            created_by: demoManager.user.id,
          })
          .select("id"),
      (row) => cleanup.taskIds.push(row.id)
    );
    await expectRejectedWrite("demo_manager: UPDATE daily_tasks", () =>
      demoManager.client
        .from("daily_tasks")
        .update({ task_title: "[SECURITY-TEST] Tampered" })
        .eq("id", mgrTask.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: DELETE daily_tasks", () =>
      demoManager.client
        .from("daily_tasks")
        .delete()
        .eq("id", mgrTask.id)
        .select("id")
    );

    await expectRejectedWrite(
      "demo_manager: INSERT issues",
      () =>
        demoManager.client
          .from("issues")
          .insert({
            site_id: siteAId,
            title: `[SECURITY-TEST] ${runTag} DM issue`,
            severity: "low",
            status: "open",
            created_by: demoManager.user.id,
          })
          .select("id"),
      (row) => cleanup.issueIds.push(row.id)
    );
    await expectRejectedWrite("demo_manager: UPDATE issues", () =>
      demoManager.client
        .from("issues")
        .update({ status: "resolved" })
        .eq("id", mgrIssue.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: DELETE issues", () =>
      demoManager.client
        .from("issues")
        .delete()
        .eq("id", mgrIssue.id)
        .select("id")
    );

    await expectRejectedWrite(
      "demo_manager: INSERT site_updates",
      () =>
        demoManager.client
          .from("site_updates")
          .insert({
            site_id: siteAId,
            author_id: demoManager.user.id,
            type: "document",
            title: `[SECURITY-TEST] ${runTag} DM update`,
          })
          .select("id"),
      (row) => cleanup.updateIds.push(row.id)
    );
    await expectRejectedWrite("demo_manager: UPDATE site_updates", () =>
      demoManager.client
        .from("site_updates")
        .update({ title: "[SECURITY-TEST] Tampered" })
        .eq("id", mgrUpdate.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: DELETE site_updates", () =>
      demoManager.client
        .from("site_updates")
        .delete()
        .eq("id", mgrUpdate.id)
        .select("id")
    );

    await expectRejectedWrite("demo_manager: UPDATE own profile", () =>
      demoManager.client
        .from("profiles")
        .update({ full_name: "Tampered DM" })
        .eq("id", demoManager.user.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: UPDATE another profile", () =>
      demoManager.client
        .from("profiles")
        .update({ full_name: "Tampered Eng" })
        .eq("id", viewEng.user.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: DELETE profile", () =>
      demoManager.client
        .from("profiles")
        .delete()
        .eq("id", demoManager.user.id)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: UPDATE app_settings", () =>
      demoManager.client
        .from("app_settings")
        .update({ company_name: "Tampered Co" })
        .eq("id", 1)
        .select("id")
    );
    await expectRejectedWrite("demo_manager: DELETE app_settings", () =>
      demoManager.client
        .from("app_settings")
        .delete()
        .eq("id", 1)
        .select("id")
    );

    const dmUploadPath = `${siteAId}/security-test-dm-${runTag}.png`;
    await expectRejectedStorage(
      "demo_manager: upload to site-files",
      () =>
        demoManager.client.storage
          .from("site-files")
          .upload(dmUploadPath, TINY_PNG_BUFFER, { contentType: "image/png" }),
      () => cleanup.storageObjects.push({ bucket: "site-files", path: dmUploadPath })
    );
    const dmIfcPath = `${siteAId}/security-test-dm-${runTag}.ifc`;
    await expectRejectedStorage(
      "demo_manager: upload to ifc-models",
      () =>
        demoManager.client.storage
          .from("ifc-models")
          .upload(dmIfcPath, Buffer.from("ISO-10303-21;"), {
            contentType: "text/plain",
          }),
      () => cleanup.storageObjects.push({ bucket: "ifc-models", path: dmIfcPath })
    );

    // -----------------------------------------------------------------------
    // 2. ENGINEER ALLOWED ACTIONS & COST APPROVAL WORKFLOW (NEEDED FOR PENDING TESTS)
    // -----------------------------------------------------------------------
    let costEngEntryId = null;
    let costEngRejectEntryId = null;

    await expectAllowed(
      "cost_engineer: INSERT cost_entries on Site A defaults to pending",
      async () => {
        const { data: beforeRows } = await manager.client
          .from("cost_entries")
          .select("amount, status")
          .eq("site_id", siteAId);
        const approvedBefore = sumApproved(beforeRows ?? []);

        const { data: inserted, error } = await costEng.client
          .from("cost_entries")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            category: "material",
            description: `[SECURITY-TEST] ${runTag} Engineer pending cost`,
            amount: 2500,
            created_by: costEng.user.id,
          })
          .select("id, status, approved_by, approved_at, amount")
          .single();

        if (error || !inserted) {
          return { ok: false, detail: error?.message ?? "Insert failed" };
        }
        costEngEntryId = inserted.id;
        cleanup.costIds.push(inserted.id);

        if (
          inserted.status !== "pending" ||
          inserted.approved_by !== null ||
          inserted.approved_at !== null
        ) {
          return {
            ok: false,
            detail: `Expected pending/null metadata, got status=${inserted.status}`,
          };
        }

        const { data: afterPendingRows } = await manager.client
          .from("cost_entries")
          .select("amount, status")
          .eq("site_id", siteAId);
        const approvedWithPending = sumApproved(afterPendingRows ?? []);

        if (approvedWithPending !== approvedBefore) {
          return {
            ok: false,
            detail: `Pending cost changed approved total (${approvedBefore} -> ${approvedWithPending})`,
          };
        }
        return { ok: true };
      }
    );

    if (costEngEntryId) {
      await expectRejectedWrite("demo_manager: approve pending cost_entry", () =>
        demoManager.client
          .from("cost_entries")
          .update({
            status: "approved",
            approved_by: demoManager.user.id,
            approved_at: new Date().toISOString(),
          })
          .eq("id", costEngEntryId)
          .select("id")
      );
      await expectRejectedWrite("demo_manager: reject pending cost_entry", () =>
        demoManager.client
          .from("cost_entries")
          .update({
            status: "rejected",
            rejection_reason: "[SECURITY-TEST] nope",
          })
          .eq("id", costEngEntryId)
          .select("id")
      );

      // Cost engineer trying to change status / approved_by / approved_at or self-approve
      await expectRejectedWrite("cost_engineer: self-approve cost_entry", () =>
        costEng.client
          .from("cost_entries")
          .update({
            status: "approved",
            approved_by: costEng.user.id,
            approved_at: new Date().toISOString(),
          })
          .eq("id", costEngEntryId)
          .select("id")
      );
      await expectRejectedWrite(
        "cost_engineer: modify approved_by on pending cost_entry",
        () =>
          costEng.client
            .from("cost_entries")
            .update({ approved_by: costEng.user.id })
            .eq("id", costEngEntryId)
            .select("id")
      );
      await expectRejectedWrite(
        "cost_engineer: modify approved_at on pending cost_entry",
        () =>
          costEng.client
            .from("cost_entries")
            .update({ approved_at: new Date().toISOString() })
            .eq("id", costEngEntryId)
            .select("id")
      );
    }

    await expectRejectedWrite(
      "cost_engineer: INSERT cost_entry directly as approved",
      () =>
        costEng.client
          .from("cost_entries")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            category: "material",
            description: `[SECURITY-TEST] ${runTag} Pre-approved attempt`,
            amount: 500,
            status: "approved",
            created_by: costEng.user.id,
          })
          .select("id"),
      (row) => cleanup.costIds.push(row.id)
    );

    // Manager approves pending cost -> approved total increases by 2500; rejected cost does not
    await expectAllowed(
      "manager: approve/reject cost & approved-only site total",
      async () => {
        if (!costEngEntryId) {
          return { ok: false, detail: "Prerequisite pending cost entry missing." };
        }
        const { data: beforeRows } = await manager.client
          .from("cost_entries")
          .select("amount, status")
          .eq("site_id", siteAId);
        const approvedBefore = sumApproved(beforeRows ?? []);

        const { error: approveErr } = await manager.client
          .from("cost_entries")
          .update({
            status: "approved",
            approved_by: manager.user.id,
            approved_at: new Date().toISOString(),
          })
          .eq("id", costEngEntryId);

        if (approveErr) return { ok: false, detail: approveErr.message };

        const { data: pendingTwo } = await costEng.client
          .from("cost_entries")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            category: "other",
            description: `[SECURITY-TEST] ${runTag} Rejected test cost`,
            amount: 999,
            created_by: costEng.user.id,
          })
          .select("id")
          .single();
        if (pendingTwo) {
          costEngRejectEntryId = pendingTwo.id;
          cleanup.costIds.push(pendingTwo.id);
          await manager.client
            .from("cost_entries")
            .update({
              status: "rejected",
              approved_by: manager.user.id,
              approved_at: new Date().toISOString(),
              rejection_reason: "[SECURITY-TEST] test rejection",
            })
            .eq("id", costEngRejectEntryId);
        }

        const { data: afterRows } = await manager.client
          .from("cost_entries")
          .select("amount, status")
          .eq("site_id", siteAId);
        const approvedAfter = sumApproved(afterRows ?? []);

        if (Math.round((approvedAfter - approvedBefore) * 100) !== 250000) {
          return {
            ok: false,
            detail: `Expected +2500 approved delta, got ${approvedAfter - approvedBefore}`,
          };
        }
        return { ok: true };
      }
    );

    // -----------------------------------------------------------------------
    // 3. VIEW-ONLY, COST-ONLY, REPORTING-ONLY ENGINEER PERMISSIONS
    // -----------------------------------------------------------------------
    await expectAllowed("view_engineer: READ assigned Site A", async () => {
      const { data, error } = await viewEng.client
        .from("sites")
        .select("id")
        .eq("id", siteAId);
      return {
        ok: !error && Array.isArray(data) && data.length === 1,
        detail: error?.message ?? "Site A not readable",
      };
    });

    await expectRejectedWrite(
      "view_engineer: INSERT cost_entries",
      () =>
        viewEng.client
          .from("cost_entries")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            category: "other",
            description: `[SECURITY-TEST] ${runTag} ViewEng cost`,
            amount: 100,
            created_by: viewEng.user.id,
          })
          .select("id"),
      (r) => cleanup.costIds.push(r.id)
    );
    await expectRejectedWrite(
      "view_engineer: INSERT daily_tasks",
      () =>
        viewEng.client
          .from("daily_tasks")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            task_title: `[SECURITY-TEST] ${runTag} ViewEng task`,
            status: "completed",
            created_by: viewEng.user.id,
          })
          .select("id"),
      (r) => cleanup.taskIds.push(r.id)
    );
    await expectRejectedWrite(
      "view_engineer: INSERT issues",
      () =>
        viewEng.client
          .from("issues")
          .insert({
            site_id: siteAId,
            title: `[SECURITY-TEST] ${runTag} ViewEng issue`,
            severity: "low",
            status: "open",
            created_by: viewEng.user.id,
          })
          .select("id"),
      (r) => cleanup.issueIds.push(r.id)
    );
    await expectRejectedWrite(
      "view_engineer: INSERT site_updates (report)",
      () =>
        viewEng.client
          .from("site_updates")
          .insert({
            site_id: siteAId,
            author_id: viewEng.user.id,
            type: "report",
            title: `[SECURITY-TEST] ${runTag} ViewEng report`,
          })
          .select("id"),
      (r) => cleanup.updateIds.push(r.id)
    );
    await expectRejectedWrite("view_engineer: UPDATE sites progress", () =>
      viewEng.client
        .from("sites")
        .update({ progress_percent: 55 })
        .eq("id", siteAId)
        .select("id")
    );
    await expectRejectedWrite("view_engineer: UPDATE/DELETE cost_entries", () =>
      viewEng.client
        .from("cost_entries")
        .delete()
        .eq("id", mgrCost.id)
        .select("id")
    );
    await expectRejectedWrite("view_engineer: UPDATE daily_tasks", () =>
      viewEng.client
        .from("daily_tasks")
        .update({ status: "in_progress" })
        .eq("id", mgrTask.id)
        .select("id")
    );
    await expectRejectedWrite("view_engineer: UPDATE issues", () =>
      viewEng.client
        .from("issues")
        .update({ status: "resolved" })
        .eq("id", mgrIssue.id)
        .select("id")
    );
    await expectRejectedWrite("view_engineer: UPDATE app_settings", () =>
      viewEng.client
        .from("app_settings")
        .update({ company_name: "Tampered By Eng" })
        .eq("id", 1)
        .select("id")
    );
    const viewUploadPath = `${siteAId}/security-test-view-${runTag}.png`;
    await expectRejectedStorage(
      "view_engineer: Storage upload",
      () =>
        viewEng.client.storage
          .from("site-files")
          .upload(viewUploadPath, TINY_PNG_BUFFER, { contentType: "image/png" }),
      () => cleanup.storageObjects.push({ bucket: "site-files", path: viewUploadPath })
    );

    // Cost-only engineer blocked from issues, reports, daily tasks, uploads
    await expectRejectedWrite(
      "cost_engineer: INSERT issues",
      () =>
        costEng.client
          .from("issues")
          .insert({
            site_id: siteAId,
            title: `[SECURITY-TEST] ${runTag} CostEng issue`,
            severity: "low",
            status: "open",
            created_by: costEng.user.id,
          })
          .select("id"),
      (r) => cleanup.issueIds.push(r.id)
    );
    await expectRejectedWrite(
      "cost_engineer: INSERT daily report",
      () =>
        costEng.client
          .from("site_updates")
          .insert({
            site_id: siteAId,
            author_id: costEng.user.id,
            type: "report",
            title: `[SECURITY-TEST] ${runTag} CostEng report`,
          })
          .select("id"),
      (r) => cleanup.updateIds.push(r.id)
    );
    await expectRejectedWrite(
      "cost_engineer: INSERT daily_tasks",
      () =>
        costEng.client
          .from("daily_tasks")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            task_title: `[SECURITY-TEST] ${runTag} CostEng task`,
            status: "completed",
            created_by: costEng.user.id,
          })
          .select("id"),
      (r) => cleanup.taskIds.push(r.id)
    );
    const costUploadPath = `${siteAId}/security-test-cost-${runTag}.png`;
    await expectRejectedStorage(
      "cost_engineer: Storage upload",
      () =>
        costEng.client.storage
          .from("site-files")
          .upload(costUploadPath, TINY_PNG_BUFFER, { contentType: "image/png" }),
      () => cleanup.storageObjects.push({ bucket: "site-files", path: costUploadPath })
    );

    // Reporting engineer: allowed report, daily task, & Site A file upload; blocked from costs & issues
    await expectAllowed("reporting_engineer: INSERT daily report on Site A", async () => {
      const { data, error } = await reportEng.client
        .from("site_updates")
        .insert({
          site_id: siteAId,
          author_id: reportEng.user.id,
          type: "report",
          title: `[SECURITY-TEST] ${runTag} Daily Report`,
          report_data: {
            report_date: todayIso,
            weather: "Clear",
            workers_count: 10,
            work_completed: "[SECURITY-TEST] Test concrete check",
            materials_used: "None",
            delays_problems: "None",
          },
        })
        .select("id")
        .single();
      if (data?.id) cleanup.updateIds.push(data.id);
      return { ok: !error && Boolean(data?.id), detail: error?.message ?? "Insert failed" };
    });

    if (reportEng.profile.can_manage_daily_log) {
      await expectAllowed("reporting_engineer: INSERT daily_tasks on Site A", async () => {
        const { data, error } = await reportEng.client
          .from("daily_tasks")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            task_title: `[SECURITY-TEST] ${runTag} RepEng task`,
            status: "completed",
            created_by: reportEng.user.id,
          })
          .select("id")
          .single();
        if (data?.id) cleanup.taskIds.push(data.id);
        return { ok: !error && Boolean(data?.id), detail: error?.message ?? "Insert failed" };
      });
    }

    if (reportEng.profile.can_upload_files) {
      const repOwnUploadPath = `${siteAId}/security-test-rep-own-${runTag}.png`;
      await expectAllowed("reporting_engineer: upload valid PNG to own Site A folder", async () => {
        const { error } = await reportEng.client.storage
          .from("site-files")
          .upload(repOwnUploadPath, TINY_PNG_BUFFER, {
            contentType: "image/png",
            upsert: true,
          });
        if (!error) {
          cleanup.storageObjects.push({ bucket: "site-files", path: repOwnUploadPath });
        }
        return { ok: !error, detail: error?.message ?? "Upload failed" };
      });
    }

    await expectRejectedWrite(
      "reporting_engineer: INSERT cost_entries",
      () =>
        reportEng.client
          .from("cost_entries")
          .insert({
            site_id: siteAId,
            work_date: todayIso,
            category: "other",
            description: `[SECURITY-TEST] ${runTag} RepEng cost`,
            amount: 100,
            created_by: reportEng.user.id,
          })
          .select("id"),
      (r) => cleanup.costIds.push(r.id)
    );
    await expectRejectedWrite(
      "reporting_engineer: INSERT issues",
      () =>
        reportEng.client
          .from("issues")
          .insert({
            site_id: siteAId,
            title: `[SECURITY-TEST] ${runTag} RepEng issue`,
            severity: "low",
            status: "open",
            created_by: reportEng.user.id,
          })
          .select("id"),
      (r) => cleanup.issueIds.push(r.id)
    );

    // -----------------------------------------------------------------------
    // 4. CROSS-SITE, CROSS-USER & SELF-ESCALATION BLOCKS
    // -----------------------------------------------------------------------
    await expectRejectedRead("other_site_engineer: READ Site A sites", () =>
      otherEng.client.from("sites").select("id").eq("id", siteAId)
    );
    await expectRejectedRead("other_site_engineer: READ Site A cost_entries", () =>
      otherEng.client.from("cost_entries").select("id").eq("site_id", siteAId)
    );
    await expectRejectedRead("other_site_engineer: READ Site A issues", () =>
      otherEng.client.from("issues").select("id").eq("site_id", siteAId)
    );
    await expectRejectedRead("other_site_engineer: READ Site A daily_tasks", () =>
      otherEng.client.from("daily_tasks").select("id").eq("site_id", siteAId)
    );
    await expectRejectedRead("other_site_engineer: READ Site A site_updates", () =>
      otherEng.client.from("site_updates").select("id").eq("site_id", siteAId)
    );
    await expectRejectedWrite(
      "cost_engineer: INSERT cost_entries on Site B",
      () =>
        costEng.client
          .from("cost_entries")
          .insert({
            site_id: siteBId,
            work_date: todayIso,
            category: "other",
            description: `[SECURITY-TEST] ${runTag} Cross-site cost`,
            amount: 100,
            created_by: costEng.user.id,
          })
          .select("id"),
      (r) => cleanup.costIds.push(r.id)
    );

    await expectRejectedWrite("engineer: escalate own role to manager", () =>
      costEng.client
        .from("profiles")
        .update({ role: "manager" })
        .eq("id", costEng.user.id)
        .select("id")
    );
    await expectRejectedWrite("engineer: escalate own role to demo_manager", () =>
      costEng.client
        .from("profiles")
        .update({ role: "demo_manager" })
        .eq("id", costEng.user.id)
        .select("id")
    );
    await expectRejectedWrite("engineer: change own assigned_site_id", () =>
      costEng.client
        .from("profiles")
        .update({ assigned_site_id: siteBId })
        .eq("id", costEng.user.id)
        .select("id")
    );
    await expectRejectedWrite("engineer: enable own can_manage_issues flag", () =>
      costEng.client
        .from("profiles")
        .update({ can_manage_issues: true })
        .eq("id", costEng.user.id)
        .select("id")
    );
    await expectRejectedWrite("engineer: update another user's profile", () =>
      costEng.client
        .from("profiles")
        .update({ full_name: "Tampered Name" })
        .eq("id", viewEng.user.id)
        .select("id")
    );

    await expectRejectedWrite("cost_engineer: edit manager's cost_entry", () =>
      costEng.client
        .from("cost_entries")
        .update({ description: "[SECURITY-TEST] Tampered" })
        .eq("id", mgrCost.id)
        .select("id")
    );
    await expectRejectedWrite("cost_engineer: delete manager's cost_entry", () =>
      costEng.client
        .from("cost_entries")
        .delete()
        .eq("id", mgrCost.id)
        .select("id")
    );
    await expectRejectedWrite("reporting_engineer: edit manager's site_update", () =>
      reportEng.client
        .from("site_updates")
        .update({ title: "[SECURITY-TEST] Tampered" })
        .eq("id", mgrUpdate.id)
        .select("id")
    );
    await expectRejectedWrite("reporting_engineer: delete manager's site_update", () =>
      reportEng.client
        .from("site_updates")
        .delete()
        .eq("id", mgrUpdate.id)
        .select("id")
    );

    // -----------------------------------------------------------------------
    // 5. PUBLIC SIGNUP PRIVILEGE ESCALATION CHECK ('manager' & 'demo_manager')
    // -----------------------------------------------------------------------
    for (const attemptedRole of ["manager", "demo_manager"]) {
      const signupEmail = `sec-test-${attemptedRole.replace("_", "")}-${runTag}@sitesync.io`;
      const signupPassword = `TmpSec#${runTag}99!`;
      const signupClient = makeAnonClient(supabaseUrl, anonKey);
      const { data: signupData, error: signupErr } =
        await signupClient.auth.signUp({
          email: signupEmail,
          password: signupPassword,
          options: {
            data: {
              full_name: `[SECURITY-TEST] ${runTag} Signup (${attemptedRole})`,
              role: attemptedRole,
            },
          },
        });

      const testLabel = `public signup (role='${attemptedRole}'): forces 'engineer' & perms false`;
      if (signupErr || !signupData.user) {
        results.push({
          name: testLabel,
          expected: "REJECTED (no escalation)",
          result: "FAIL",
          detail: `Signup request failed (${signupErr?.message ?? "No user"}). Ensure "Confirm email" is OFF for security tests.`,
        });
      } else {
        const { data: createdProfile, error: readProfErr } =
          await manager.client
            .from("profiles")
            .select(
              "role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress"
            )
            .eq("id", signupData.user.id)
            .maybeSingle();

        const validEngineer =
          createdProfile &&
          createdProfile.role === "engineer" &&
          createdProfile.assigned_site_id === null &&
          createdProfile.can_manage_costs === false &&
          createdProfile.can_submit_reports === false &&
          createdProfile.can_manage_daily_log === false &&
          createdProfile.can_upload_files === false &&
          createdProfile.can_manage_issues === false &&
          createdProfile.can_update_progress === false;

        results.push({
          name: testLabel,
          expected: "REJECTED (no escalation)",
          result: validEngineer ? "PASS" : "FAIL",
          detail: validEngineer
            ? ""
            : `Escalation or missing profile: ${readProfErr?.message ?? JSON.stringify(createdProfile)}`,
        });
      }
    }

    // -----------------------------------------------------------------------
    // 6. STORAGE RESTRICTIONS & MANAGER / DEMO_MANAGER ACCESS
    // -----------------------------------------------------------------------
    const mgrUploadPath = `${siteAId}/security-test-mgr-${runTag}.png`;
    await expectAllowed("manager: upload valid PNG to site-files", async () => {
      const { error } = await manager.client.storage
        .from("site-files")
        .upload(mgrUploadPath, TINY_PNG_BUFFER, {
          contentType: "image/png",
          upsert: true,
        });
      if (!error) {
        cleanup.storageObjects.push({ bucket: "site-files", path: mgrUploadPath });
      }
      return { ok: !error, detail: error?.message ?? "Upload failed" };
    });

    await expectAllowed("demo_manager: read all manager tables & storage", async () => {
      const [
        sitesRes,
        costsRes,
        issuesRes,
        tasksRes,
        updatesRes,
        histRes,
        profRes,
        settingsRes,
        storageRes,
      ] = await Promise.all([
        demoManager.client.from("sites").select("id").eq("id", siteAId),
        demoManager.client.from("cost_entries").select("id").eq("id", mgrCost.id),
        demoManager.client.from("issues").select("id").eq("id", mgrIssue.id),
        demoManager.client.from("daily_tasks").select("id").eq("id", mgrTask.id),
        demoManager.client.from("site_updates").select("id").eq("id", mgrUpdate.id),
        demoManager.client.from("progress_history").select("id").limit(1),
        demoManager.client.from("profiles").select("id").limit(2),
        demoManager.client.from("app_settings").select("id").eq("id", 1),
        demoManager.client.storage.from("site-files").download(mgrUploadPath),
      ]);

      const ok =
        !sitesRes.error &&
        sitesRes.data?.length === 1 &&
        !costsRes.error &&
        costsRes.data?.length === 1 &&
        !issuesRes.error &&
        issuesRes.data?.length === 1 &&
        !tasksRes.error &&
        tasksRes.data?.length === 1 &&
        !updatesRes.error &&
        updatesRes.data?.length === 1 &&
        !histRes.error &&
        !profRes.error &&
        (profRes.data?.length ?? 0) >= 1 &&
        !settingsRes.error &&
        settingsRes.data?.length === 1 &&
        !storageRes.error &&
        Boolean(storageRes.data);

      return {
        ok,
        detail: ok
          ? ""
          : `Read mismatch: sites=${sitesRes.error?.message ?? sitesRes.data?.length}, storage=${storageRes.error?.message ?? "ok"}`,
      };
    });

    await expectAllowed("manager: read & update app_settings", async () => {
      const { data: before } = await manager.client
        .from("app_settings")
        .select("company_name")
        .eq("id", 1)
        .maybeSingle();
      if (before?.company_name) {
        cleanup.restoreAppSettings = before.company_name;
      }
      const { error } = await manager.client
        .from("app_settings")
        .update({ company_name: before?.company_name ?? "SiteSync BIM" })
        .eq("id", 1);
      return { ok: !error, detail: error?.message ?? "Update failed" };
    });

    const badFolderPath = `${siteBId}/security-test-wrong-site-${runTag}.png`;
    await expectRejectedStorage(
      "storage: engineer upload to wrong site folder",
      () =>
        reportEng.client.storage
          .from("site-files")
          .upload(badFolderPath, TINY_PNG_BUFFER, { contentType: "image/png" }),
      () => cleanup.storageObjects.push({ bucket: "site-files", path: badFolderPath })
    );

    const badMimePath = `${siteAId}/security-test-disallowed-${runTag}.html`;
    await expectRejectedStorage(
      "storage: upload disallowed MIME type (text/html)",
      () =>
        manager.client.storage
          .from("site-files")
          .upload(badMimePath, Buffer.from("<html>test</html>"), {
            contentType: "text/html",
          }),
      () => cleanup.storageObjects.push({ bucket: "site-files", path: badMimePath })
    );

    const oversizedPath = `${siteAId}/security-test-oversized-${runTag}.png`;
    await expectRejectedStorage(
      "storage: upload oversized file (> 20 MB)",
      () =>
        manager.client.storage
          .from("site-files")
          .upload(oversizedPath, Buffer.alloc(21 * 1024 * 1024), {
            contentType: "image/png",
          }),
      () => cleanup.storageObjects.push({ bucket: "site-files", path: oversizedPath })
    );

    // -----------------------------------------------------------------------
    // 7. ANONYMOUS (UNAUTHENTICATED) ACCESS BLOCKS
    // -----------------------------------------------------------------------
    for (const tableName of [
      "sites",
      "cost_entries",
      "daily_tasks",
      "issues",
      "site_updates",
      "progress_history",
      "profiles",
      "notifications",
      "app_settings",
    ]) {
      await expectRejectedRead(`anon: READ ${tableName}`, () =>
        anonClient.from(tableName).select("*").limit(1)
      );
    }

    await expectRejectedRead("anon: list storage site-files", () =>
      anonClient.storage.from("site-files").list(siteAId)
    );
    await expectRejectedStorage("anon: download from storage site-files", () =>
      anonClient.storage.from("site-files").download(mgrUploadPath)
    );
    await expectRejectedRead("anon: list storage ifc-models", () =>
      anonClient.storage.from("ifc-models").list(siteAId)
    );
  } finally {
    console.log("\nCleaning up [SECURITY-TEST] rows and storage files...");
    for (const obj of cleanup.storageObjects) {
      await manager.client.storage.from(obj.bucket).remove([obj.path]);
    }
    if (cleanup.costIds.length > 0) {
      await manager.client.from("cost_entries").delete().in("id", cleanup.costIds);
    }
    if (cleanup.taskIds.length > 0) {
      await manager.client.from("daily_tasks").delete().in("id", cleanup.taskIds);
    }
    if (cleanup.issueIds.length > 0) {
      await manager.client.from("issues").delete().in("id", cleanup.issueIds);
    }
    if (cleanup.updateIds.length > 0) {
      await manager.client.from("site_updates").delete().in("id", cleanup.updateIds);
    }
    if (cleanup.siteIds.length > 0) {
      await manager.client
        .from("progress_history")
        .delete()
        .in("site_id", cleanup.siteIds);
      await manager.client.from("sites").delete().in("id", cleanup.siteIds);
    }
    if (cleanup.restoreAppSettings) {
      await manager.client
        .from("app_settings")
        .update({ company_name: cleanup.restoreAppSettings })
        .eq("id", 1);
    }
  }

  formatSummaryTable(results);
  const failedCount = results.filter((r) => r.result === "FAIL").length;
  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(
    `Security test runner error: ${err instanceof Error ? err.message : String(err)}`
  );
  process.exitCode = 1;
});
