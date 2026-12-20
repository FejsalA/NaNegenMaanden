import "server-only";
import { createHash, createHmac } from "node:crypto";
import { isIP } from "node:net";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, type Session } from "@supabase/supabase-js";
import type { AdminDataset } from "@/lib/admin";
import { checkoutRpc, databaseConfigured } from "./checkout-db";

const adminCookie = "nnm_admin";
const searchCookie = (dataset: AdminDataset) => `nnm_admin_search_${dataset}`;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const jwtPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
export type StaffRole = "admin" | "check_in";
type StaffMember = { user_id: string; full_name: string; role: StaffRole };
export type StaffSession = StaffMember & { tokenHash: string };

function adminSite() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configured) return null;
  try {
    const url = new URL(configured);
    if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
      return url;
    }
  } catch {
    return null;
  }
  return null;
}

export function adminAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !databaseConfigured() || !adminSite()) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, {
      ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
    }) },
  });
}

export const readStaffSession = cache(async (): Promise<StaffSession | null> => {
  const token = (await cookies()).get(adminCookie)?.value;
  if (!token || !jwtPattern.test(token)) return null;

  try {
    const auth = adminAuthClient();
    if (!auth) return null;

    const { data: { user }, error } = await auth.auth.getUser(token);
    if (error || !user || user.is_anonymous) return null;

    const tokenHash = hashToken(token);
    const [member] = await checkoutRpc<StaffMember[]>("read_staff_session", {
      p_user_id: user.id, p_token_hash: tokenHash,
    });
    return member ? { ...member, tokenHash } : null;
  } catch {
    console.error("admin_session_unavailable");
    return null;
  }
});

export async function readAdminSession() {
  const member = await readStaffSession();
  return member?.role === "admin" ? member : null;
}

export function staffHome(role: StaffRole) {
  return role === "admin" ? "/admin" : "/admin/scanner";
}

export async function requireStaff() {
  const member = await readStaffSession();
  if (!member) redirect("/admin/login");
  return member;
}

export async function requireAdmin() {
  const member = await requireStaff();
  if (member.role !== "admin") redirect("/admin/scanner");
  return member;
}

export function sameAdminOrigin(origin: string | null) {
  return Boolean(origin && origin === adminSite()?.origin);
}

export async function allowAdminAuthentication() {
  const requestHeaders = await headers();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret || !sameAdminOrigin(requestHeaders.get("origin"))) return false;
  const forwarded = process.env.VERCEL === "1" ? requestHeaders.get("x-vercel-forwarded-for")?.split(",")[0].trim() : undefined;
  const address = forwarded && isIP(forwarded) ? forwarded : "shared";
  return checkoutRpc<boolean>("take_checkout_rate_limit", {
    p_scope_hash: createHmac("sha256", secret).update(`admin-login:v1:${address}`).digest("hex"),
  });
}

export async function startAdminSession(session: Session): Promise<StaffRole | null> {
  const site = adminSite();
  const timestamp = Math.floor(Date.now() / 1000);
  const seconds = Math.min(3600, (session.expires_at ?? timestamp + session.expires_in) - timestamp);
  if (!site || !jwtPattern.test(session.access_token) || !Number.isInteger(seconds) || seconds < 1) {
    return null;
  }
  const member = await readStaffMember(session.user.id);
  if (!member) return null;
  const opened = await checkoutRpc<boolean>("open_admin_session", {
    p_user_id: session.user.id, p_token_hash: hashToken(session.access_token), p_seconds: seconds,
  });
  if (!opened) return null;

  const store = await cookies();
  for (const dataset of ["orders", "tickets"] as const) {
    store.set(searchCookie(dataset), "", { httpOnly: true, secure: site.protocol === "https:", path: "/admin", maxAge: 0 });
  }
  store.set(adminCookie, session.access_token, {
    httpOnly: true, secure: site.protocol === "https:", sameSite: "lax", path: "/admin", maxAge: seconds,
  });
  return member.role;
}

export async function readStaffMember(userId: string) {
  const [member] = await checkoutRpc<StaffMember[]>("staff_member", { p_user_id: userId });
  return member ?? null;
}

export async function endAdminSession() {
  const store = await cookies();
  const token = store.get(adminCookie)?.value;
  if (token && jwtPattern.test(token)) {
    await checkoutRpc("close_admin_session", { p_token_hash: hashToken(token) });
  }
  for (const name of [adminCookie, searchCookie("orders"), searchCookie("tickets")]) {
    store.set(name, "", {
      httpOnly: true, secure: adminSite()?.protocol === "https:", sameSite: "lax", path: "/admin", maxAge: 0,
    });
  }
}

export async function readAdminSearch(dataset: AdminDataset) {
  return (await cookies()).get(searchCookie(dataset))?.value ?? "";
}

export async function storeAdminSearch(dataset: AdminDataset, search: string) {
  (await cookies()).set(searchCookie(dataset), search, {
    httpOnly: true, secure: adminSite()?.protocol === "https:", sameSite: "lax", path: "/admin", maxAge: search ? 3600 : 0,
  });
}
