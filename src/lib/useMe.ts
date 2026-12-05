import { useEffect, useState } from "react";

export type Me = { user: string | null; admin: boolean; root: boolean };
let cache: Me | null = null;

/** ログイン中のアカウントと権限（loaded=false の間は権限なしとして扱う） */
export function useMe(): { me: Me; loaded: boolean } {
  const [me, setMe] = useState<Me>(cache ?? { user: null, admin: false, root: false });
  const [loaded, setLoaded] = useState(cache !== null);
  useEffect(() => {
    void fetch("/api/admin/me").then((r) => (r.ok ? r.json() : null)).then((j: Me | null) => {
      if (j) { cache = j; setMe(j); }
      setLoaded(true);
    }).catch(() => setLoaded(true));
  }, []);
  return { me, loaded };
}
