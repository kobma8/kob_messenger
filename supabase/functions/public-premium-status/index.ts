import { jsonResponse, preflight, createAdminClient } from "../_shared/http.ts";

Deno.serve(async (req: Request) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);

  try {
    const body = await req.json();
    const usernames = Array.isArray(body?.usernames)
      ? [...new Set(body.usernames
          .filter((name: unknown): name is string => typeof name === "string")
          .map((name: string) => name.toLowerCase())
          .filter((name: string) => /^@[a-z0-9_]{3,20}$/.test(name)))]
          .slice(0, 100)
      : [];

    if (usernames.length === 0) return jsonResponse({ ok: true, premiumUsernames: [] });

    const client = createAdminClient();
    const { data, error } = await client.rpc("get_kob_premium_usernames", {
      p_usernames: usernames,
    });
    if (error) {
      console.error("Premium badge lookup failed:", error.message);
      return jsonResponse({ ok: false, error: "status_lookup_failed" }, 500);
    }

    const premiumUsernames = Array.isArray(data)
      ? data.map((row: string | { username?: string }) =>
          typeof row === "string" ? row : row.username).filter(Boolean)
      : [];
    return jsonResponse({ ok: true, premiumUsernames });
  } catch (error) {
    console.error("Premium public lookup failed:", error);
    return jsonResponse({ ok: false, error: "server_not_configured_or_unavailable" }, 500);
  }
});
