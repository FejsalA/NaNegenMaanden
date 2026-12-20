"use server";

import { redirect } from "next/navigation";
import { adminFilters, adminListUrl, type AdminDataset } from "@/lib/admin";
import {
  adminAuthClient, allowAdminAuthentication, endAdminSession, readStaffMember, requireAdmin,
  staffHome, startAdminSession, storeAdminSearch, type StaffRole,
} from "@/lib/server/admin-auth";

export async function signInAdmin(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" || password.length === 0 || password.length > 128) redirect("/admin/login?error=denied");

  let outcome = "unavailable";
  let role: StaffRole | null = null;
  try {
    const client = adminAuthClient();
    if (client) {
      if (await allowAdminAuthentication()) {
        const { data: { session }, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        role = !error && session ? await startAdminSession(session) : null;
        outcome = "denied";
      } else {
        outcome = "limit";
      }
    }
  } catch {
    console.error("admin_sign_in_failed");
  }
  redirect(role ? staffHome(role) : `/admin/login?error=${outcome}`);
}

export async function activateAdmin(formData: FormData) {
  const tokenHash = formData.get("token_hash");
  const password = formData.get("password");
  if (typeof tokenHash !== "string" || !/^[A-Za-z0-9_-]{32,128}$/.test(tokenHash)) {
    redirect("/admin/activate?error=denied");
  }
  if (typeof password !== "string" || password.length < 12 || password.length > 128 ||
      password !== formData.get("confirmation")) return { error: "Gebruik twee gelijke wachtwoorden van 12 tot 128 tekens." };

  let outcome = "unavailable";
  let role: StaffRole | null = null;
  try {
    const client = adminAuthClient();
    if (client) {
      if (!await allowAdminAuthentication()) return { error: "Te veel pogingen. Probeer het over enkele minuten opnieuw." };
      const { data: { session }, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: "invite" });
      if (!error && session) {
        const member = await readStaffMember(session.user.id);
        if (member) {
          const result = await client.auth.updateUser({ password });
          role = !result.error ? await startAdminSession(session) : null;
        }
      }
      outcome = "denied";
    }
  } catch {
    console.error("admin_activation_failed");
  }
  redirect(role ? staffHome(role) : `/admin/activate?error=${outcome}`);
}

export async function signOutAdmin() {
  let failed = false;
  try {
    await endAdminSession();
  } catch {
    failed = true;
    console.error("admin_sign_out_failed");
  }
  redirect(failed ? "/admin/login?error=logout" : "/admin/login");
}

export async function applyAdminFilters(dataset: AdminDataset, formData: FormData) {
  await requireAdmin();
  if (dataset !== "orders" && dataset !== "tickets") redirect("/admin");
  const search = formData.get("q");
  const status = formData.get("status");
  const reset = formData.get("intent") === "reset";
  const filters = adminFilters(dataset, !reset && typeof search === "string" ? search : "",
    !reset && typeof status === "string" ? status : null, null);
  await storeAdminSearch(dataset, filters.search);
  redirect(adminListUrl(`/admin/${dataset}`, filters));
}
