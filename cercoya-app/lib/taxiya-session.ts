export type TaxiyaSession = {
  access_token: string;
  refresh_token?: string;
  user_id: string;
  expires_at?: number;
};

type RefreshResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  expires_in?: number;
  user?: { id?: string };
  error?: string;
  error_description?: string;
};

let refreshInFlight: Promise<TaxiyaSession | null> | null = null;

export async function getTaxiyaSession(): Promise<TaxiyaSession | null> {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem("taxiya_session");
  if (!raw) return null;

  let session: TaxiyaSession;
  try {
    session = JSON.parse(raw) as TaxiyaSession;
  } catch {
    window.localStorage.removeItem("taxiya_session");
    return null;
  }
  if (!session.access_token || !session.user_id) {
    window.localStorage.removeItem("taxiya_session");
    return null;
  }

  const expiresAt = typeof session.expires_at === "number" ? session.expires_at : 0;
  if (expiresAt > Math.floor(Date.now() / 1000) + 120) return session;
  if (!session.refresh_token) {
    if (expiresAt > Math.floor(Date.now() / 1000)) return session;
    window.localStorage.removeItem("taxiya_session");
    return null;
  }
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) return session;

    try {
      const response = await fetch(supabaseUrl + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: anonKey },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
        cache: "no-store",
      });
      const result = await response.json() as RefreshResponse;
      if (!response.ok || !result.access_token || !result.user?.id || result.user.id !== session.user_id) {
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          window.localStorage.removeItem("taxiya_session");
          return null;
        }
        return expiresAt > Math.floor(Date.now() / 1000) ? session : null;
      }

      const refreshed: TaxiyaSession = {
        access_token: result.access_token,
        refresh_token: result.refresh_token || session.refresh_token,
        user_id: result.user.id,
        expires_at: result.expires_at || Math.floor(Date.now() / 1000) + (result.expires_in || 3600),
      };
      window.localStorage.setItem("taxiya_session", JSON.stringify(refreshed));
      return refreshed;
    } catch {
      return expiresAt > Math.floor(Date.now() / 1000) ? session : null;
    }
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}
