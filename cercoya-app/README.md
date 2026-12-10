# CERCOYA app

## Registration

The registration page is available at `/register` in Spanish, English, Russian, and French. People can create passenger or driver accounts. Drivers select Taxi or VTC and submit their vehicle details for manual permit review.

## Connect the existing CERCOYA Supabase database

This project already has a database foundation with `profiles`, `vehicles`, `documents`, `rides`, and `payments`. Do not run a second full schema that recreates those tables.

1. In Supabase **SQL Editor**, run `supabase/schema.sql`. This is an additive migration for the existing CERCOYA schema: it adds the profile city field and updates the existing Auth signup trigger to create driver profiles and pending vehicles.
2. Copy `.env.example` to `.env.local`.
3. In Supabase **Project Settings → API**, copy the Project URL and the publishable (or legacy anon) key into `.env.local`.
4. Restart the dev server after changing environment variables: stop it with Ctrl+C, then run `npm run dev`.
5. Open `/register` or use the **Create account** link on the home page.

Driver vehicles are saved in the same Auth signup transaction, including when email confirmation is enabled. Every new driver vehicle starts with permit status `pending`, unavailable and inactive; it must be reviewed and activated by an administrator before it can be offered to passengers.

**Security:** never put a Supabase `service_role` or secret key in a `NEXT_PUBLIC_*` variable or browser code. The browser uses only the publishable/anon key.

**Current scope:** registration foundation only. Permit review is manual. Driver availability controls, live matching, trip dispatch, payments, and the 5% commission processing still need implementation.
