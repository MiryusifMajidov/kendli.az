CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE TYPE "public"."lang" AS ENUM('az', 'ru');--> statement-breakpoint
CREATE TYPE "public"."listing_category" AS ENUM('land', 'machinery', 'market', 'service');--> statement-breakpoint
CREATE TYPE "public"."deal_type" AS ENUM('sale', 'rent');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('pending', 'active', 'rejected', 'sold', 'archived');--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone" varchar(16) NOT NULL,
	"name" varchar(80),
	"avatar_url" varchar(512),
	"lang" "lang" DEFAULT 'az' NOT NULL,
	"font_scale" real DEFAULT 1.15 NOT NULL,
	"verified_level" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "users_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "land_details" (
	"listing_id" uuid PRIMARY KEY NOT NULL,
	"property_type" varchar(32),
	"land_category" varchar(32),
	"has_water" boolean DEFAULT false NOT NULL,
	"has_document" boolean DEFAULT false NOT NULL,
	"near_road" boolean DEFAULT false NOT NULL,
	"has_power" boolean DEFAULT false NOT NULL,
	"boundary" geometry(point)
);
--> statement-breakpoint
CREATE TABLE "listing_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"object_key" varchar(200) NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"width" integer,
	"height" integer
);
--> statement-breakpoint
CREATE TABLE "listing_types" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "listing_types_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"category" "listing_category" NOT NULL,
	"slug" varchar(48) NOT NULL,
	"name_az" varchar(60) NOT NULL,
	"name_ru" varchar(60) NOT NULL,
	"is_other" boolean DEFAULT false NOT NULL,
	"sort" smallint DEFAULT 100 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "listing_types_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"category" "listing_category" NOT NULL,
	"type_id" smallint,
	"other_text" varchar(40),
	"deal_type" "deal_type" DEFAULT 'sale' NOT NULL,
	"title" varchar(60) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"lang" varchar(2) DEFAULT 'az' NOT NULL,
	"price_total_q" bigint,
	"price_unit_q" bigint,
	"unit" varchar(8),
	"quantity" numeric(14, 3),
	"district_id" integer,
	"village" varchar(80),
	"location" geometry(point),
	"status" "listing_status" DEFAULT 'pending' NOT NULL,
	"vip_until" timestamp with time zone,
	"bumped_at" timestamp with time zone DEFAULT now() NOT NULL,
	"views_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "machinery_details" (
	"listing_id" uuid PRIMARY KEY NOT NULL,
	"brand" varchar(40),
	"model" varchar(40),
	"year" smallint,
	"condition" varchar(12),
	"engine_hours" integer,
	"with_driver" boolean
);
--> statement-breakpoint
CREATE TABLE "market_details" (
	"listing_id" uuid PRIMARY KEY NOT NULL,
	"kind" varchar(8) NOT NULL,
	"product_name" varchar(60),
	"wholesale" boolean,
	"min_order" varchar(30),
	"delivery" boolean,
	"breed" varchar(40),
	"age_months" smallint,
	"sex" varchar(6),
	"weight_kg" integer,
	"vaccinated" boolean
);
--> statement-breakpoint
CREATE TABLE "service_details" (
	"listing_id" uuid PRIMARY KEY NOT NULL,
	"price_basis" varchar(8) NOT NULL,
	"own_equipment" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "land_details" ADD CONSTRAINT "land_details_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_photos" ADD CONSTRAINT "listing_photos_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_type_id_listing_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."listing_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machinery_details" ADD CONSTRAINT "machinery_details_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_details" ADD CONSTRAINT "market_details_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_details" ADD CONSTRAINT "service_details_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listings_feed_idx" ON "listings" USING btree ("status","vip_until","bumped_at");--> statement-breakpoint
CREATE INDEX "listings_category_idx" ON "listings" USING btree ("category","status","bumped_at");--> statement-breakpoint
CREATE INDEX "listings_user_idx" ON "listings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "listings_location_gist" ON "listings" USING gist ("location");