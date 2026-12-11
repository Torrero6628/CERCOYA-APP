-- Remove accidental legacy tables created outside the canonical TAXIYA schema.
-- Safe both when the legacy tables exist and when they were already removed.
DROP TABLE IF EXISTS public."Profiles";
DROP TABLE IF EXISTS public."Profiles 1";
