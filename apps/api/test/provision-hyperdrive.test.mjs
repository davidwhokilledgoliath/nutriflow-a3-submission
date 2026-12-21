import { describe, expect, it, vi } from "vitest";
import { createScramVerifier, setAppLogin } from "../scripts/provision-hyperdrive.mjs";

function fakeClient({ denySetting, verified = true, loginEnabled = false, samplingDisabled = true } = {}) {
  return {
    query: vi.fn(async (sql) => {
      if (sql === denySetting) throw new Error("permission denied");
      if (sql.includes("AS audit_present")) return { rows: [{
        audit_present: true, stats_present: true, sample_disabled: samplingDisabled,
        transaction_sample_disabled: samplingDisabled, explain_enabled: true,
      }] };
      if (sql.includes("AS statement_log")) return { rows: [{
        statement_log: true, error_statement: true, error_details: true, slow_queries: true,
        query_sampling: true, transaction_sampling: true, statement_stats: true,
        audit: true, plan_log: verified, debug_output: true,
      }] };
      if (sql.includes("FROM pg_roles")) {
        return { rows: [{ rolcanlogin: loginEnabled, rolbypassrls: false, rolsuper: false }] };
      }
      return { rows: [] };
    }),
  };
}

// Synthetic fixture, never a live credential.
const verifier = createScramVerifier("local-test-fixture", Buffer.alloc(16));
const alterRole = (client) => client.query.mock.calls.findIndex(([sql]) => sql.startsWith("ALTER ROLE"));

describe("Hyperdrive credential provisioning", () => {
  it("checks transaction-local protections before sending the verifier", async () => {
    const client = fakeClient();
    await setAppLogin(client, verifier);
    const sql = client.query.mock.calls.flat();
    expect(sql[0]).toBe("BEGIN");
    expect(sql).not.toContain("SET LOCAL log_min_duration_sample = '-1'");
    const verificationIndex = sql.findIndex((query) => query.includes("AS statement_log"));
    expect(sql.indexOf("SET LOCAL auto_explain.log_min_duration = '-1'")).toBeLessThan(verificationIndex);
    expect(alterRole(client)).toBeGreaterThan(verificationIndex);
    expect(sql.filter((query) => query.includes(verifier))).toEqual([
      `ALTER ROLE nutriflow_app LOGIN PASSWORD '${verifier}'`,
    ]);
    expect(sql.at(-1)).toBe("COMMIT");
  });

  it.each([
    { denySetting: "SET LOCAL log_min_messages = 'fatal'" },
    { denySetting: "SET LOCAL log_min_duration_sample = '-1'", samplingDisabled: false },
    { denySetting: "SET LOCAL auto_explain.log_min_duration = '-1'" },
    { verified: false },
    { loginEnabled: true },
  ])("rolls back without sending the verifier when a guard fails (%j)", async (options) => {
    const client = fakeClient(options);
    await expect(setAppLogin(client, verifier)).rejects.toThrow();
    expect(alterRole(client)).toBe(-1);
    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
  });

  it("refuses untrusted verifier text before connecting to SQL", async () => {
    const client = fakeClient();
    await expect(setAppLogin(client, "not a verifier")).rejects.toThrow();
    expect(client.query).not.toHaveBeenCalled();
  });
});
