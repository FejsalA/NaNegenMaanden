"use server";

import { checkoutAttemptPattern } from "@/lib/checkout";
import { requireSandboxOwner, startSandbox, processSandbox } from "@/lib/server/admin-sandbox";

export async function beginTest() {
  await requireSandboxOwner();
  try { return await startSandbox(); }
  catch { console.error("sandbox_start_failed"); return null; }
}

export async function verifyTest(id: string) {
  await requireSandboxOwner();
  if (typeof id !== "string" || !checkoutAttemptPattern.test(id)) return "missing";
  try { return await processSandbox(id); }
  catch { console.error("sandbox_verification_failed"); return "failed"; }
}
