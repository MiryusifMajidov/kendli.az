-- Phone and WhatsApp taps used to be stored with an unsalted hash of the user id or IP address, which can be
-- turned back into the address. Counters never read viewer_hash, so the rows stay and only the code becomes random.
-- No schema change: the previous API version keeps working after a rollback.
UPDATE "listing_events"
SET "viewer_hash" = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
WHERE "type" IN ('phone_click', 'whatsapp_click');
