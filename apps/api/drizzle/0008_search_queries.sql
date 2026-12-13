CREATE TABLE "search_queries" (
	"q_folded" varchar(60) PRIMARY KEY NOT NULL,
	"display" varchar(60) NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"results_count" integer DEFAULT 0 NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "search_queries_trgm" ON "search_queries" USING gin ("q_folded" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "search_queries_popular_idx" ON "search_queries" USING btree ("count");