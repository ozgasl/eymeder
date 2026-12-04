import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { authService, type AuthUser } from "@/services/authService";
import { committeeService } from "@/services/committeeService";
import { NO_COMMITTEE_ACCESS, type CommitteeAccess } from "@/lib/committees/permissions";

export interface CommitteeAccessState {
  loading: boolean;
  user: AuthUser | null;
  access: CommitteeAccess;
}

/**
 * Oturumdaki kullanıcının komite modülündeki konumu (aktif dönem, admin mi,
 * kurul görevi, komite üyelikleri). Yalnızca arayüz kararları için; gerçek
 * zorlama RLS ve API route'larında.
 */
export function useCommitteeAccess(): CommitteeAccessState {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [access, setAccess] = useState<CommitteeAccess>(NO_COMMITTEE_ACCESS);

  useEffect(() => {
    let active = true;
    (async () => {
      const current = await authService.getCurrentUser();
      if (!current) {
        router.push("/auth/login");
        return;
      }
      const nextAccess = await committeeService.getMyAccess();
      if (!active) return;
      setUser(current);
      setAccess(nextAccess);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { loading, user, access };
}
