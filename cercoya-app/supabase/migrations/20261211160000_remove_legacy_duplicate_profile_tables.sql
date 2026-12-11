-- Remove accidental legacy tables created outside the canonical TAXIYA schema.
-- Verified empty (0 rows), no foreign keys reference them, and RLS denies client access.
DROP TABLE public."Profiles";
DROP TABLE public."Profiles 1";
