# CERCOYA app

## Registration

The registration page is available at `/register` in Spanish, English, Russian, and French. People can create passenger or driver accounts. Drivers select Taxi or VTC and submit their vehicle details for manual permit review.

## Supabase setup

1. Open your Supabase project and go to **SQL Editor**.
2. Run the complete script in `supabase/schema.sql`.
3. Copy `.env.example` to `.env.local`.
4. In **Project Settings → API**, copy the Project URL and the publishable (or legacy anon) key into `.env.local`.
5. Restart the dev server after changing environment variables: stop it with Ctrl+C, then run `npm run dev`.
6. Open `/register` or use the **Create account** link on the home page.

The database trigger creates the profile and, for drivers, a pending vehicle record during Auth signup. This also works when email confirmation is enabled, because vehicle details are saved as part of the signup transaction.

**Security:** never put a Supabase `service_role` or secret key in a `NEXT_PUBLIC_*` variable or browser code. The browser uses only the publishable/anon key; database access is constrained by Row Level Security.

**Current scope:** first registration slice only. Permit references are stored for manual review; automatic legal verification, live driver matching, trip dispatch, payments, and 5% commission processing are not implemented yet.
