import { FEATURES } from "@/lib/features";

export function usesGivingHome(pathname: string, user?: { role?: string | null } | null) {
  return FEATURES.newHome && pathname === "/" && (!user || user.role?.replace(/^ROLE_/, "") === "DONOR");
}
