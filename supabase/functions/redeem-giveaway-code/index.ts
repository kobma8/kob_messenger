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
    const code = typeof body?.code === "string" ? body.code.toUpperCase().replace(/\s+/g, "") : "";

    if (!isValidAccount(accountId, username, claimKey)) {
      return jsonResponse({ ok: false, error: "invalid_account_data" }, 400);
    }
    if (!/^KOB-[A-HJ-NP-Z2-9]{5}(?:-[A-HJ-NP-Z2-9]{5}){3}$/.test(code)) {
      return jsonResponse({ ok: false, error: "invalid_code_format" }, 400);
    }

    const client = createAdminClient();
    const { data, error } = await client.rpc("redeem_kob_giveaway_code", {
      p_code_hash: await sha256(code),
      p_account_id: accountId,
      p_username: username,
      p_claim_key_hash: await sha256(claimKey),
    });

    if (error) {
      console.error("Premium code redemption failed:", error.message);
      return jsonResponse({ ok: false, error: "redemption_failed" }, 500);
    }

    const result = data as Record<string, unknown>;
    return jsonResponse(result, result?.ok === true ? 200 : 400);
  } catch (error) {
    console.error("Premium code request failed:", error);
    return jsonResponse({ ok: false, error: "server_not_configured_or_unavailable" }, 500);
  }
});
