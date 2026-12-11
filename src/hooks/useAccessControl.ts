import { useEffect } from "react";
import { useRouter } from "next/router";
import {
  useAuthAccess,
  type MembershipTier,
  type StaffRole,
} from "@/contexts/AuthAccessContext";
import type { AuthUser } from "@/services/authService";

export type { MembershipTier, StaffRole };

export interface AccessControlState {
  loading: boolean;
  user: AuthUser | null;
  tier: MembershipTier;
  role: StaffRole;
  isDernekUyesi: boolean;
  isStaff: boolean;
}

interface UseAccessControlOptions {
  /** Redirect to /auth/login when there is no session. Defaults to true. */
  redirectIfUnauthenticated?: boolean;
}

/**
 * Central place to read a signed-in user's membership tier (mezun_uye /
 * dernek_uyesi) and staff role (admin / moderator / member) for feature
 * gating. Backed by AuthAccessProvider so route transitions don't re-query
 * Supabase on every page mount.
 */
export function useAccessControl(options: UseAccessControlOptions = {}): AccessControlState {
  const { redirectIfUnauthenticated = true } = options;
  const router = useRouter();
  const { loading, user, tier, role, isDernekUyesi, isStaff } = useAuthAccess();

  useEffect(() => {
    if (!loading && !user && redirectIfUnauthenticated) {
      router.push("/auth/login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user, redirectIfUnauthenticated]);

  return { loading, user, tier, role, isDernekUyesi, isStaff };
}
