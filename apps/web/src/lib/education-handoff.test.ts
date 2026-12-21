import { webcrypto } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { educationRedemptionKey, educationReturnPath } from "./education-handoff";
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();sessionStorage.clear();});
it("reuses a persisted attempt key without storing the code",async()=>{
 vi.stubGlobal("crypto",webcrypto);const code="a".repeat(48);const key=await educationRedemptionKey(code);expect(await educationRedemptionKey(code)).toBe(key);expect(await educationRedemptionKey("c".repeat(48))).not.toBe(key);
 const data=Object.keys(sessionStorage).map(k=>k+sessionStorage.getItem(k)).join();expect(data).not.toContain(code);expect(data).toContain(key);
});
it("only preserves a known education return route when enabled",()=>{
 vi.stubEnv("VITE_EDUCATION_ENABLED","true");expect(educationReturnPath("/app/education#activityCode="+"a".repeat(48))).toContain("/app/education#");expect(educationReturnPath("https://example.invalid")).toBe("/app");expect(educationReturnPath("//example.invalid")).toBe("/app");vi.stubEnv("VITE_EDUCATION_ENABLED","false");expect(educationReturnPath("/app/education")).toBe("/app");
});
