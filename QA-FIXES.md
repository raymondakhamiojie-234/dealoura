# Dealoura QA fixes (Dec 27, 2026)

## Do these 3 things after deploying

1. **Run `schema-phase18-qa-security-fixes.sql`** in the Supabase SQL editor (once).
2. **Fix sign-up emails (Supabase dashboard, no code):** Authentication → Emails → SMTP Settings → enable Custom SMTP.
   With Resend: host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key,
   sender `notifications@dealoura.com` (domain must be verified in Resend). Then raise Authentication → Rate Limits → emails per hour.
   Also set Authentication → URL Configuration → Site URL to `https://dealoura.vercel.app` and add `https://dealoura.vercel.app/auth/confirm` to Redirect URLs.
3. **Google sign-in branding:** the Google screen currently says "pgpzxbtevjgsiwrllgra.supabase.co". Fix with a Supabase Custom Domain
   (e.g. `auth.dealoura.com`, paid add-on), or at least set the app name, logo and authorised domain on the Google Cloud OAuth consent screen.

## Security (found while fixing, not visible from the browser)
- **Anyone could make themselves admin.** The "Users can update own profile" policy had no column limits, so any signed-in user
  could run `update user_profiles set role='admin', is_trusted=true` with the public anon key. The migration adds a trigger
  so only admins can change role / verification / email, plus an admin update policy (admin approvals of other users' levels
  were also silently blocked by RLS before).
- **All user emails were publicly readable** (`user_profiles` SELECT is open to everyone and includes `email`). The migration hides the
  email column; notifications now get the address through `get_contact_email()`, which only returns it to the user, an admin,
  or someone they're in a conversation/offer/transaction with.
- New users can only insert their own profile row as an unverified buyer.

## Code changes
- `src/utils/handle.ts` (new): username validation, `publicHandle()` never shows an email, safe seller URLs, case-insensitive platform matching, tidy account handles.
- Sign-up: username must be 3–30 letters/numbers/_/. (no emails), unique check, password min 8, confirm-password field, friendly errors (incl. the confirmation-email failure), `emailRedirectTo` set. Fields no longer wipe on error.
- Login: fields keep their values on error, error has `role="alert"`, clearer messages ("Incorrect email or password", "confirm your email first").
- Profile update validates usernames; duplicate username gives a clear message. Password change enforces 8+.
- Listing cards and listing page: no more emails as handles; "View Store" only shows for a valid handle, and seller pages decode the URL and match case-insensitively (fixes the 404). Card handle no longer runs into the niche; "Escrow Protected" badge no longer wraps. Listing "Handle" shows `@name` instead of a full URL. Page title price now "$3,488".
- Auto-created profiles (listings action) use `user_xxxxxxxx` instead of the email's first part.
- Marketplace & home: `?platform=facebook` etc. now work (case-insensitive), unknown platforms show no results instead of echoing junk. "1 asset" vs "assets". Empty-state reset goes back to `/#browse`. Marketplace title no longer double-branded.
- Filter bar: rapid clicks no longer lag a step behind (builds from latest params, platform chip highlights instantly), loading dim while updating, search has a label, every filter-chip "x" has an aria-label, a Sort chip appears so "Active filters:" is never empty.
- FAQs on home and /referral are now real expand/collapse (`<details>`).
- Navbar "List an Asset" goes straight to the new-listing form.
- `next.config.ts`: `/orders`, `/dashboard/orders`, `/dashboard/escrow` redirect to `/dashboard/transactions`; `/contact` opens support email.
- Selects that used `*` on `user_profiles` now list columns (needed once email is hidden).

## Not changed (your call)
- **Listings publish instantly as `approved`** (`actions/listings.ts`) with no admin review, while the site promises a "Rigorous Channel Audit". Say the word and I'll switch new listings to `pending` + admin approval.
- Listing images / the Webnix typo ("An healthy page") and the Forex Zone audience are listing data. Edit them in the dashboard.
- `npx tsc --noEmit` passes. Signed-in flows still need a live test once sign-up works.
