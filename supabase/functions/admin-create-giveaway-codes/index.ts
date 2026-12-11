import { corsHeaders, jsonResponse, preflight, createAdminClient, safeEqual, sha256 } from "../_shared/http.ts";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, byte => ALPHABET[byte & 31]);
  const groups = [0, 5, 10, 15].map(start => chars.slice(start, start + 5).join(""));
  return "KOB-" + groups.join("-");
}

function adminSecretIsValid(req: Request): boolean {
  const expected = Deno.env.get("KOB_GIVEAWAY_ADMIN_SECRET") ?? "";
  const supplied = req.headers.get("x-kob-admin-secret") ?? "";
  return expected.length >= 32 && supplied.length > 0 && safeEqual(expected, supplied);
}

Deno.serve(async (req: Request) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);
  if (!adminSecretIsValid(req)) return jsonResponse({ ok: false, error: "admin_unauthorized" }, 401);

  try {
    const body = await req.json();
    const count = Number(body?.count ?? 1);
    if (!Number.isInteger(count) || count < 1 || count > 20) {
      return jsonResponse({ ok: false, error: "count_must_be_1_to_20" }, 400);
    }

    const client = createAdminClient();
    const codes = Array.from({ length: count }, makeCode);
    const rows = await Promise.all(codes.map(async code => ({
      code_hash: await sha256(code),
      code_hint: code.slice(-5),
      created_by: "@kobma8",
    })));

    const { error } = await client.from("kob_giveaway_codes").insert(rows);
    if (error) {
      console.error("Could not save giveaway codes:", error.message);
      return jsonResponse({ ok: false, error: "could_not_create_codes" }, 500);
    }

    // Plaintext codes are shown only once. Only hashes are stored in the database.
    return jsonResponse({ ok: true, count, codes });
  } catch (error) {
    console.error("Giveaway code generation failed:", error);
    return jsonResponse({ ok: false, error: "server_not_configured_or_unavailable" }, 500);
  }
});
