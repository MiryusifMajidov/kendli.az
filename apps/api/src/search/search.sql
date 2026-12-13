-- Search module: accent/Azerbaijani-insensitive text matching for listings.
-- The API applies az_fold() to both the column and the bound ILIKE pattern, so search terms and text fold identically.
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Azerbaijani letters are translated explicitly (also uppercase) so the result does not depend on the
-- database collation; İ is handled before lower() to avoid the combining dot some locales produce.
CREATE OR REPLACE FUNCTION az_fold(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT public.unaccent(
    'public.unaccent'::regdictionary,
    replace(
      lower(translate($1, 'İIıƏəÖöÜüĞğŞşÇç', 'iiieeoouuggsscc')),
      U&'\0307', ''
    )
  )
$$;

CREATE INDEX IF NOT EXISTS listings_title_fold_trgm
  ON listings USING gin (az_fold(title) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS listings_description_fold_trgm
  ON listings USING gin (az_fold(description) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS listings_other_text_fold_trgm
  ON listings USING gin (az_fold(other_text) gin_trgm_ops);
