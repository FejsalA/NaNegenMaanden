import type { Metadata } from "next";
import { requireStaff } from "@/lib/server/admin-auth";
import StaffShell from "../staff-shell";
import Scanner from "./scanner";

export const metadata: Metadata = { title: "QR-scanner" };

export default async function ScannerPage() {
  const member = await requireStaff();
  return (
    <StaffShell member={member}>
      <div className="admin-heading"><h1>QR-scanner</h1></div>
      <Scanner />
    </StaffShell>
  );
}
