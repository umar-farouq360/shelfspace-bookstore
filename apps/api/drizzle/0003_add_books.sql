CREATE TABLE "books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"title" text NOT NULL,
	"authors" text NOT NULL,
	"isbn" text,
	"sku" text NOT NULL,
	"publisher" text,
	"category" text NOT NULL,
	"description" text,
	"price_ngn" integer NOT NULL,
	"stock" integer NOT NULL,
	"audience" text NOT NULL,
	"visibility" text DEFAULT 'Published' NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"cover" jsonb NOT NULL,
	"subject_or_course" text,
	"education_level" text,
	"class_or_year" text,
	"curriculum_relevance" text,
	"edition" text,
	"genre" text,
	"format" text,
	"condition" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "books_price_positive" CHECK ("books"."price_ngn" >= 1),
	CONSTRAINT "books_stock_non_negative" CHECK ("books"."stock" >= 0)
);
--> statement-breakpoint
ALTER TABLE "books" ADD CONSTRAINT "books_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "books_store_sku_active_unique" ON "books" USING btree ("store_id","sku") WHERE "books"."archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "books_store_created_idx" ON "books" USING btree ("store_id","created_at") WHERE "books"."archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "books_store_visibility_idx" ON "books" USING btree ("store_id","visibility") WHERE "books"."archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "books_store_category_idx" ON "books" USING btree ("store_id","category") WHERE "books"."archived_at" IS NULL;