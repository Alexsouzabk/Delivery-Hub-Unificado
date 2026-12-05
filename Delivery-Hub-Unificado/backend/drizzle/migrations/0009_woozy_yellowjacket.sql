ALTER TABLE "orders" ADD COLUMN "store_name" text;
--> statement-breakpoint
UPDATE "orders" AS o
SET "store_name" = s."name"
FROM "stores" AS s
WHERE s."id" = o."store_id" AND s."tenant_id" = o."tenant_id";
--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "store_name" SET NOT NULL;