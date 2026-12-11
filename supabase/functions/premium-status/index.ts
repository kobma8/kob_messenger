import { jsonResponse, preflight, createAdminClient, sha256, isValidAccount } from "../_shared/http.ts";

Deno.serve(async (req: Request) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);

  try {
    const body = await req.json();
    const accountId = body?.accountId;
    const username = typeof body?.username === "string" ? body.username.toLowerCase() : "";
    const claimKey = body?.claimKey;
    if (!isValidAccount(accountId, username, claimKey)) {
      return jsonResponse({ ok: false, error: "invalid_account_data" }, 400);
    }

    const client = createAdminClient();
    const { data, error } = await client.rpc("register_kob_giveaway_account", {
      p_account_id: accountId,
      p_username: username,
      p_claim_key_hash: await sha256(claimKey),
    });
    if (error) {
      console.error("Premium status lookup failed:", error.message);
      return jsonResponse({ ok: false, error: "status_lookup_failed" }, 500);
    }

    const result = data as Record<string, unknown>;
    return jsonResponse(result, result?.ok === true ? 200 : 403);
  } catch (error) {
    console.error("Premium status request failed:", error);
    return jsonResponse({ ok: false, error: "server_not_configured_or_unavailable" }, 500);
  }
});
