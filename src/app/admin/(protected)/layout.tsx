import { requireAdmin } from "@/lib/server/admin-auth";
import StaffShell from "../staff-shell";

export default async function ProtectedAdminLayout({ children }: LayoutProps<"/admin">) {
  return <StaffShell member={await requireAdmin()}>{children}</StaffShell>;
}
