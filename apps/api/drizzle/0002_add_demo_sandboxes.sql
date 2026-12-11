ALTER TABLE "users" ADD COLUMN "is_demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "demo_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "is_demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "users_demo_expiry_idx" ON "users" USING btree ("is_demo","demo_expires_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_demo_has_expiry" CHECK (("users"."is_demo" AND "users"."demo_expires_at" IS NOT NULL) OR (NOT "users"."is_demo"));--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_demo_never_published" CHECK (NOT ("stores"."is_demo" AND "stores"."published"));