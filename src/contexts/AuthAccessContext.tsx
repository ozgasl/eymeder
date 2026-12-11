import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { authService, type AuthUser } from "@/services/authService";
import { committeeService } from "@/services/committeeService";
import { hasCommitteeModuleAccess } from "@/lib/committees/permissions";

export type MembershipTier = "dernek_uyesi" | "mezun_uye";
export type StaffRole = "admin" | "moderator" | "member";

export interface AuthAccessState {
  loading: boolean;
  user: AuthUser | null;
  tier: MembershipTier;
  role: StaffRole;
  isDernekUyesi: boolean;
  isStaff: boolean;
  avatarUrl: string | null;
  hasCommittees: boolean;
}

export interface AuthAccessContextValue extends AuthAccessState {
  refresh: () => Promise<void>;
}

const SIGNED_OUT_STATE: AuthAccessState = {
  loading: false,
  user: null,
  tier: "mezun_uye",
  role: "member",
  isDernekUyesi: false,
  isStaff: false,
  avatarUrl: null,
  hasCommittees: false,
};

const INITIAL_STATE: AuthAccessState = {
  ...SIGNED_OUT_STATE,
  loading: true,
};

const AuthAccessContext = createContext<AuthAccessContextValue>({
  ...INITIAL_STATE,
  refresh: async () => {},
});

/**
 * Single app-wide provider for signed-in user identity, membership tier
 * (dernek_uyesi / mezun_uye), staff role (admin / moderator / member), avatar
 * URL, and committee module access. Loaded once per session and kept in sync
 * via `supabase.auth.onAuthStateChange`, avoiding redundant queries on every
 * client-side route transition.
 */
export function AuthAccessProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthAccessState>(INITIAL_STATE);
  const requestSeq = useRef(0);
  const mountedRef = useRef(true);

  const loadForUser = useCallback(async (user: AuthUser | null) => {
    const seq = ++requestSeq.current;

    if (!user) {
      if (mountedRef.current) {
        setState(SIGNED_OUT_STATE);
      }
      return;
    }

    try {
      const [{ data: profile }, { data: roleRow }, committeeAccess] = await Promise.all([
        supabase
          .from("profiles")
          .select("membership_tier, avatar_url")
          .eq("id", user.id)
          .maybeSingle(),
        supabase.from("roles").select("role").eq("user_id", user.id).maybeSingle(),
        committeeService.getMyAccess().catch(() => null),
      ]);

      if (!mountedRef.current || seq !== requestSeq.current) return;

      const tier = ((profile as any)?.membership_tier as MembershipTier) || "mezun_uye";
      const role = ((roleRow as any)?.role as StaffRole) || "member";
      const avatarUrl = ((profile as any)?.avatar_url as string | null) ?? null;

      setState({
        loading: false,
        user,
        tier,
        role,
        isDernekUyesi: tier === "dernek_uyesi",
        isStaff: role === "admin" || role === "moderator",
        avatarUrl,
        hasCommittees: committeeAccess ? hasCommitteeModuleAccess(committeeAccess) : false,
      });
    } catch (err) {
      console.error("AuthAccessProvider load failed:", err);
      if (mountedRef.current && seq === requestSeq.current) {
        setState({
          ...SIGNED_OUT_STATE,
          user,
          loading: false,
        });
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const user = await authService.getCurrentUser();
      await loadForUser(user);
    } catch (err) {
      console.error("AuthAccessProvider refresh failed:", err);
      if (mountedRef.current) {
        setState(SIGNED_OUT_STATE);
      }
    }
  }, [loadForUser]);

  useEffect(() => {
    mountedRef.current = true;
    refresh();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session?.user) {
        requestSeq.current += 1;
        if (mountedRef.current) {
          setState(SIGNED_OUT_STATE);
        }
        return;
      }

      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        const u = session.user;
        loadForUser({
          id: u.id,
          email: u.email || "",
          user_metadata: u.user_metadata,
          created_at: u.created_at,
        });
      }
    });

    return () => {
      mountedRef.current = false;
      listener.subscription.unsubscribe();
    };
  }, [loadForUser, refresh]);

  return (
    <AuthAccessContext.Provider value={{ ...state, refresh }}>
      {children}
    </AuthAccessContext.Provider>
  );
}

export function useAuthAccess(): AuthAccessContextValue {
  return useContext(AuthAccessContext);
}
