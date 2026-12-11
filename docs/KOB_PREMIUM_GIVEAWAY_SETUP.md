# KOB Premium Telegram Giveaway

This feature is for **free one-time Telegram giveaway codes**. It is separate from paid Premium checkout; no payment is collected by these endpoints.

## What is included

- A KOB profile tab where users redeem a code.
- A developer panel visible in the web UI when the current username is `@kobma8`.
- One-time codes with 100 bits of random entropy.
- Only a SHA-256 hash of each code is stored in PostgreSQL.
- A database transaction locks a free code row so only the first successful claimant can redeem it.
- Premium is looked up from the server before displaying the `PREM` badge.
- The account claim key is transferred with the existing KOB device-link code and backup export.

## Important limits of the current KOB account model

KOB's current account model is still mostly local/P2P. The new claim key helps bind a cloud record to the account instance, but it is not a full identity system:
- Anyone with the account-link code or an exported account backup also has the account claim key. Keep those files/codes private.
- Usernames are currently client-managed. This backend reserves a username once it is registered in the giveaway database, but does not replace a full sign-in/username reservation system.
- The DEV panel is visually shown for `@kobma8`, but actual code generation is protected by the server-side `KOB_GIVEAWAY_ADMIN_SECRET`. The username alone is not an authorization credential.
- The Supabase service/secret key must stay in Supabase's server environment. It must never be copied into HTML, JavaScript, APKs, or GitHub.
- Do not give real Premium benefits based on a client-side value. The backend's verified grant is the source of truth.

## 1. Create a Supabase project

Create a project in Supabase under an adult account with the appropriate permissions. Choose a database region suitable for the app's users and any applicable privacy requirements.

Dashboard: https://supabase.com/dashboard/projects

## 2. Add the public browser settings

Open the project's API settings and copy:
- Project URL
- Publishable key (or legacy anon key)

Edit `kob-cloud-config.js` in the KOB repository:

```js
window.KOB_CLOUD_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
  publishableKey: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
};
```

These two values are public browser configuration. Never use a secret/service-role key here.

## 3. Prepare the developer secret

Generate a random secret of at least 32 bytes on the developer computer:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Keep the output private. Do not send it in Telegram and do not commit it to GitHub.

In Supabase Dashboard, open **Edge Functions → Secrets** and add:

- Name: `KOB_GIVEAWAY_ADMIN_SECRET`
- Value: the random output generated above

Supabase injects the project's server-side URL and secret key into Edge Functions. The code uses the newer `SUPABASE_SECRET_KEYS` environment variable when available and falls back to the legacy service-role variable.

## 4. Deploy the database and Edge Functions

Install the Supabase CLI, then in a local clone of this repository run:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase functions deploy admin-create-giveaway-codes
supabase functions deploy redeem-giveaway-code
supabase functions deploy premium-status
supabase functions deploy public-premium-status
```

The `supabase/config.toml` file sets `verify_jwt = false` for these endpoints because KOB currently uses its own account claim key rather than Supabase Auth. The account endpoints validate that claim key; the admin endpoint requires the separate high-entropy developer secret.

## 5. Generate codes in KOB

1. Deploy/publish the KOB web branch with the configured `kob-cloud-config.js`.
2. Open KOB and make sure the account username is exactly `@kobma8`.
3. Open Profile → 🎁 Коды.
4. In the developer panel, enter the `KOB_GIVEAWAY_ADMIN_SECRET` and choose 1–20 codes.
5. Press **Создать коды**.
6. Copy and save the codes immediately. The plaintext codes are returned once and are not stored in the database.
7. Publish them in the Telegram channel.

The admin secret is sent to the Edge Function over HTTPS for that request and is not saved by KOB. Never publish or share it.

## 6. How users redeem

The user opens Profile → 🎁 Коды, pastes a code and presses **Активировать Premium**. The first successful database transaction claims that code. All later attempts receive the already-used/invalid response. A successful claim creates a permanent row in `kob_premium_grants` and the PREM badge is then read from the server.

For another device, create a fresh device-link code from the updated KOB version so the account claim key is carried with the account.

## Troubleshooting

- **"KOB Cloud ещё не подключён"**: check `kob-cloud-config.js`, publish the file and reload the page.
- **"admin_unauthorized"**: verify that `KOB_GIVEAWAY_ADMIN_SECRET` is set in Supabase Edge Function Secrets and that the same value was entered in the developer panel.
- **"account_key_mismatch"**: the device does not have the same KOB account claim key. Re-link from the original device using a newly generated link code.
- **"username_already_registered"**: another cloud account has already registered that username. The current KOB app does not yet have a full username recovery/transfer workflow.

## Official documentation

- Supabase Edge Functions quickstart: https://supabase.com/docs/guides/functions/quickstart
- Supabase Edge Function secrets: https://supabase.com/docs/guides/functions/secrets
- Supabase Edge Function deployment: https://supabase.com/docs/guides/functions/deploy
