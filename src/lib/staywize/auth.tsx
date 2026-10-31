import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "./api.functions";

/** Session state + StayWize profile (name, phone, host flag) from the server. */
export function useAuth() {
  const qc = useQueryClient();
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setUid(s?.user.id ?? null);
      qc.invalidateQueries();
    });
    supabase.auth.getSession().then(({ data }) => setUid(data.session?.user.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, [qc]);
  const me = useQuery({ queryKey: ["me", uid], queryFn: () => getMe(), enabled: !!uid });
  return { ready: uid !== undefined && (!uid || !me.isLoading), signedIn: !!uid, user: me.data ?? null };
}

export const signOut = () => supabase.auth.signOut();
