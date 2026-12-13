-- Smart search: Cyrillic-aware folding and one trigram index over all listing text.
-- az_search() is az_fold() followed by Cyrillic (Russian and Azerbaijani Cyrillic) to Azerbaijani-style
-- Latin, so "трактор", "Traktor" and "TRAKTOR" all become "traktor" and "картошка" meets "kartoşka".
-- Function bodies are schema-qualified: index builds run with a restricted search_path (PostgreSQL 17).
-- Its TypeScript twin is normalizeText() in src/search/search.normalize.ts; keep the two identical.
CREATE OR REPLACE FUNCTION az_search(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT translate(
    replace(replace(replace(replace(replace(public.az_fold($1), 'щ', 'sc'), 'ц', 'ts'), 'я', 'ya'), 'ю', 'yu'), 'ж', 'j'),
    'абвгдезийклмнопрстуфхчшыэәөүғҝһҹјіъь',
    'abvgdeziyklmnoprstufxcsieeougghcyi'
  )
$$;
--> statement-breakpoint
-- The searchable document of a listing. Search matches word-start regexes and pg_trgm word similarity
-- against exactly this expression, so the index below serves both.
CREATE OR REPLACE FUNCTION listing_search_doc(title text, description text, other_text text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT public.az_search(coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(other_text, ''))
$$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS listings_search_doc_trgm
  ON listings USING gin (listing_search_doc(title, description, other_text) gin_trgm_ops);
--> statement-breakpoint
-- Did-you-mean and suggestions compare single title words; titles are short, so a title-only index helps
-- the prefix/fuzzy title lookups of /search/suggest.
CREATE INDEX IF NOT EXISTS listings_title_search_trgm
  ON listings USING gin (public.az_search(title) gin_trgm_ops);
