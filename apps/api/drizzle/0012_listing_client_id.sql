ALTER TABLE "listings" ADD COLUMN "client_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "listings_user_client_uq" ON "listings" USING btree ("user_id","client_id");