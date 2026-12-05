CREATE TYPE "public"."courier_document_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."courier_document_type" AS ENUM('identity', 'driver_license', 'vehicle');--> statement-breakpoint
CREATE TYPE "public"."courier_status" AS ENUM('active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."courier_type" AS ENUM('own', 'third_party');--> statement-breakpoint
CREATE TYPE "public"."delivery_job_status" AS ENUM('offered', 'accepted', 'picked_up', 'in_transit', 'delivered', 'declined', 'cancelled');--> statement-breakpoint
CREATE TABLE "courier_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"courier_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"document_type" "courier_document_type" NOT NULL,
	"document_reference" text NOT NULL,
	"expires_at" date,
	"status" "courier_document_status" DEFAULT 'pending' NOT NULL,
	"review_note" text,
	"submitted_by_user_id" uuid NOT NULL,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courier_documents_courier_type_uq" UNIQUE("courier_id","document_type"),
	CONSTRAINT "courier_documents_reference_ck" CHECK (length(btrim("courier_documents"."document_reference")) BETWEEN 2 AND 200),
	CONSTRAINT "courier_documents_review_ck" CHECK ((
      "courier_documents"."status" = 'pending' AND "courier_documents"."reviewed_at" IS NULL AND "courier_documents"."reviewed_by_user_id" IS NULL
    ) OR (
      "courier_documents"."status" <> 'pending' AND "courier_documents"."reviewed_at" IS NOT NULL AND "courier_documents"."reviewed_by_user_id" IS NOT NULL
    ))
);
--> statement-breakpoint
ALTER TABLE "courier_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "couriers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "courier_type" NOT NULL,
	"phone" text NOT NULL,
	"status" "courier_status" DEFAULT 'active' NOT NULL,
	"is_online" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "couriers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "couriers_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id")
);
--> statement-breakpoint
ALTER TABLE "couriers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "delivery_job_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"from_status" "delivery_job_status",
	"to_status" "delivery_job_status" NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivery_job_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "delivery_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"courier_id" uuid NOT NULL,
	"order_id" uuid,
	"pos_sale_id" uuid,
	"status" "delivery_job_status" DEFAULT 'offered' NOT NULL,
	"earning_amount" numeric(10, 2) NOT NULL,
	"confirmation_code_hash" text NOT NULL,
	"confirmation_code_attempts" integer DEFAULT 0 NOT NULL,
	"confirmation_code_locked_at" timestamp with time zone,
	"recipient_name" text,
	"assigned_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"picked_up_at" timestamp with time zone,
	"in_transit_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"declined_at" timestamp with time zone,
	CONSTRAINT "delivery_jobs_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id"),
	CONSTRAINT "delivery_jobs_target_ck" CHECK (("delivery_jobs"."order_id" IS NOT NULL) <> ("delivery_jobs"."pos_sale_id" IS NOT NULL)),
	CONSTRAINT "delivery_jobs_earning_ck" CHECK ("delivery_jobs"."earning_amount" >= 0),
	CONSTRAINT "delivery_jobs_code_attempts_ck" CHECK ("delivery_jobs"."confirmation_code_attempts" BETWEEN 0 AND 5),
	CONSTRAINT "delivery_jobs_accepted_at_ck" CHECK ("delivery_jobs"."status" NOT IN ('accepted', 'picked_up', 'in_transit', 'delivered') OR "delivery_jobs"."accepted_at" IS NOT NULL),
	CONSTRAINT "delivery_jobs_picked_up_at_ck" CHECK ("delivery_jobs"."status" NOT IN ('picked_up', 'in_transit', 'delivered') OR "delivery_jobs"."picked_up_at" IS NOT NULL),
	CONSTRAINT "delivery_jobs_in_transit_at_ck" CHECK ("delivery_jobs"."status" NOT IN ('in_transit', 'delivered') OR "delivery_jobs"."in_transit_at" IS NOT NULL),
	CONSTRAINT "delivery_jobs_delivery_proof_ck" CHECK ("delivery_jobs"."status" <> 'delivered' OR (
      "delivery_jobs"."delivered_at" IS NOT NULL AND "delivery_jobs"."recipient_name" IS NOT NULL
      AND length(btrim("delivery_jobs"."recipient_name")) BETWEEN 2 AND 120
    ))
);
--> statement-breakpoint
ALTER TABLE "delivery_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id");--> statement-breakpoint
ALTER TABLE "courier_documents" ADD CONSTRAINT "courier_documents_submitted_by_user_id_users_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courier_documents" ADD CONSTRAINT "courier_documents_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courier_documents" ADD CONSTRAINT "courier_documents_courier_tenant_store_fk" FOREIGN KEY ("courier_id","tenant_id","store_id") REFERENCES "public"."couriers"("id","tenant_id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "couriers" ADD CONSTRAINT "couriers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "couriers" ADD CONSTRAINT "couriers_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_job_history" ADD CONSTRAINT "delivery_job_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_job_history" ADD CONSTRAINT "delivery_job_history_job_tenant_store_fk" FOREIGN KEY ("job_id","tenant_id","store_id") REFERENCES "public"."delivery_jobs"("id","tenant_id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_assigned_by_user_id_users_id_fk" FOREIGN KEY ("assigned_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_courier_tenant_store_fk" FOREIGN KEY ("courier_id","tenant_id","store_id") REFERENCES "public"."couriers"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_order_tenant_store_fk" FOREIGN KEY ("order_id","tenant_id","store_id") REFERENCES "public"."orders"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_pos_sale_tenant_store_fk" FOREIGN KEY ("pos_sale_id","tenant_id","store_id") REFERENCES "public"."pos_sales"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "courier_documents_courier_status_idx" ON "courier_documents" USING btree ("courier_id","status");--> statement-breakpoint
CREATE INDEX "couriers_store_status_online_idx" ON "couriers" USING btree ("store_id","status","is_online");--> statement-breakpoint
CREATE INDEX "delivery_job_history_job_created_idx" ON "delivery_job_history" USING btree ("job_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_jobs_order_active_uq" ON "delivery_jobs" USING btree ("order_id") WHERE "delivery_jobs"."order_id" IS NOT NULL AND "delivery_jobs"."status" NOT IN ('declined', 'cancelled');--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_jobs_pos_sale_active_uq" ON "delivery_jobs" USING btree ("pos_sale_id") WHERE "delivery_jobs"."pos_sale_id" IS NOT NULL AND "delivery_jobs"."status" NOT IN ('declined', 'cancelled');--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_jobs_courier_active_uq" ON "delivery_jobs" USING btree ("courier_id") WHERE "delivery_jobs"."status" IN ('offered', 'accepted', 'picked_up', 'in_transit');--> statement-breakpoint
CREATE INDEX "delivery_jobs_courier_status_created_idx" ON "delivery_jobs" USING btree ("courier_id","status","created_at");--> statement-breakpoint
CREATE INDEX "delivery_jobs_store_status_created_idx" ON "delivery_jobs" USING btree ("store_id","status","created_at");--> statement-breakpoint
CREATE POLICY "orders_assigned_courier_update" ON "orders" AS PERMISSIVE FOR UPDATE TO public USING (status IN ('awaiting_courier', 'picked_up', 'in_transit') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.order_id = "orders"."id" AND j.tenant_id = "orders"."tenant_id"
          AND j.store_id = "orders"."store_id" AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      )) WITH CHECK (status IN ('picked_up', 'in_transit', 'delivered') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.order_id = "orders"."id" AND j.tenant_id = "orders"."tenant_id"
          AND j.store_id = "orders"."store_id" AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      ));--> statement-breakpoint
CREATE POLICY "pos_sales_assigned_courier_update" ON "pos_sales" AS PERMISSIVE FOR UPDATE TO public USING (kitchen_status IN ('awaiting_courier', 'picked_up', 'in_transit') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.pos_sale_id = "pos_sales"."id" AND j.tenant_id = "pos_sales"."tenant_id"
          AND j.store_id = "pos_sales"."store_id" AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      )) WITH CHECK (kitchen_status IN ('picked_up', 'in_transit', 'delivered') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.pos_sale_id = "pos_sales"."id" AND j.tenant_id = "pos_sales"."tenant_id"
          AND j.store_id = "pos_sales"."store_id" AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      ));--> statement-breakpoint
CREATE POLICY "courier_documents_self_or_store" ON "courier_documents" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = "courier_documents"."courier_id" AND c.user_id = app_current_user()
      )) WITH CHECK (app_is_platform()
        OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
        OR (status = 'pending' AND reviewed_at IS NULL AND reviewed_by_user_id IS NULL AND EXISTS (
          SELECT 1 FROM couriers c WHERE c.id = "courier_documents"."courier_id"
            AND c.tenant_id = "courier_documents"."tenant_id" AND c.store_id = "courier_documents"."store_id"
            AND c.user_id = app_current_user()
        )));--> statement-breakpoint
CREATE POLICY "couriers_read" ON "couriers" AS PERMISSIVE FOR SELECT TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR user_id = app_current_user());--> statement-breakpoint
CREATE POLICY "couriers_manager_insert" ON "couriers" AS PERMISSIVE FOR INSERT TO public WITH CHECK (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
));--> statement-breakpoint
CREATE POLICY "couriers_manager_or_self_update" ON "couriers" AS PERMISSIVE FOR UPDATE TO public USING ((tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR user_id = app_current_user()) WITH CHECK ((tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR user_id = app_current_user());--> statement-breakpoint
CREATE POLICY "delivery_job_history_access" ON "delivery_job_history" AS PERMISSIVE FOR ALL TO public USING (EXISTS (
        SELECT 1 FROM delivery_jobs j WHERE j.id = "delivery_job_history"."job_id" AND j.tenant_id = "delivery_job_history"."tenant_id"
          AND j.store_id = "delivery_job_history"."store_id" AND (
            app_is_platform()
            OR (j.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR EXISTS (
            SELECT 1 FROM couriers c WHERE c.id = j.courier_id AND c.user_id = app_current_user()
          ))
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM delivery_jobs j WHERE j.id = "delivery_job_history"."job_id" AND j.tenant_id = "delivery_job_history"."tenant_id"
          AND j.store_id = "delivery_job_history"."store_id" AND (
            app_is_platform()
            OR (j.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR EXISTS (
            SELECT 1 FROM couriers c WHERE c.id = j.courier_id AND c.user_id = app_current_user()
          ))
      ));--> statement-breakpoint
CREATE POLICY "delivery_jobs_tenant_or_assigned_courier" ON "delivery_jobs" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = "delivery_jobs"."courier_id" AND c.user_id = app_current_user()
      )) WITH CHECK (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = "delivery_jobs"."courier_id" AND c.user_id = app_current_user()
      ));--> statement-breakpoint
ALTER POLICY "notifications_read_write" ON "notifications" TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
        OR recipient_user_id = app_current_user()
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j
          INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = "notifications"."order_id" AND j.tenant_id = "notifications"."tenant_id"
            AND c.user_id = app_current_user()
        )) WITH CHECK (app_is_platform()
        OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
        OR EXISTS (
          SELECT 1 FROM orders o
          WHERE o.id = "notifications"."order_id" AND o.tenant_id = "notifications"."tenant_id"
            AND (
              o.customer_user_id = app_current_user()
              OR EXISTS (
                SELECT 1 FROM delivery_jobs j
                INNER JOIN couriers c ON c.id = j.courier_id
                WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                  AND c.user_id = app_current_user()
              )
            )
        ));--> statement-breakpoint
ALTER POLICY "order_items_order_visibility" ON "order_items" TO public USING (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_items"."order_id" AND o.tenant_id = "order_items"."tenant_id"
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR o.customer_user_id = app_current_user()
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                AND c.user_id = app_current_user()
            ))
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_items"."order_id" AND o.tenant_id = "order_items"."tenant_id"
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR o.customer_user_id = app_current_user())
      ));--> statement-breakpoint
ALTER POLICY "order_status_history_visibility" ON "order_status_history" TO public USING (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_status_history"."order_id" AND o.tenant_id = "order_status_history"."tenant_id"
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR o.customer_user_id = app_current_user()
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                AND c.user_id = app_current_user()
            ))
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_status_history"."order_id" AND o.tenant_id = "order_status_history"."tenant_id"
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR o.customer_user_id = app_current_user()
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                AND c.user_id = app_current_user()
            ))
      ));--> statement-breakpoint
ALTER POLICY "orders_tenant_read" ON "orders" TO public USING (app_is_platform()
        OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j
          INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = "orders"."id" AND j.tenant_id = "orders"."tenant_id"
            AND c.user_id = app_current_user()
        ));--> statement-breakpoint
ALTER POLICY "orders_tenant_update" ON "orders" TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))) WITH CHECK (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)));--> statement-breakpoint
ALTER POLICY "pos_sale_items_parent_visibility" ON "pos_sale_items" TO public USING (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_items"."sale_id" AND s.tenant_id = "pos_sale_items"."tenant_id"
          AND s.store_id = "pos_sale_items"."store_id" AND (
            app_is_platform()
            OR (s.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.pos_sale_id = s.id AND j.tenant_id = s.tenant_id
                AND j.store_id = s.store_id AND c.user_id = app_current_user()
            )
          )
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_items"."sale_id" AND s.tenant_id = "pos_sale_items"."tenant_id"
          AND s.store_id = "pos_sale_items"."store_id" AND (
            app_is_platform() OR (s.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
          )
      ));--> statement-breakpoint
ALTER POLICY "pos_sale_status_history_visibility" ON "pos_sale_status_history" TO public USING (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_status_history"."sale_id" AND s.tenant_id = "pos_sale_status_history"."tenant_id"
          AND s.store_id = "pos_sale_status_history"."store_id" AND (
            app_is_platform()
            OR (s.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.pos_sale_id = s.id AND j.tenant_id = s.tenant_id
                AND j.store_id = s.store_id AND c.user_id = app_current_user()
            )
          )
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_status_history"."sale_id" AND s.tenant_id = "pos_sale_status_history"."tenant_id"
          AND s.store_id = "pos_sale_status_history"."store_id" AND (
            app_is_platform()
            OR (s.tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.pos_sale_id = s.id AND j.tenant_id = s.tenant_id
                AND j.store_id = s.store_id AND c.user_id = app_current_user()
            )
          )
      ));--> statement-breakpoint
ALTER POLICY "pos_sales_tenant_read" ON "pos_sales" TO public USING (app_is_platform()
        OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j
          INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.pos_sale_id = "pos_sales"."id" AND j.tenant_id = "pos_sales"."tenant_id"
            AND j.store_id = "pos_sales"."store_id" AND c.user_id = app_current_user()
        ));--> statement-breakpoint
GRANT SELECT, INSERT ON couriers TO deliveryhub_app;--> statement-breakpoint
GRANT UPDATE (is_online, updated_at) ON couriers TO deliveryhub_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON courier_documents TO deliveryhub_app;--> statement-breakpoint
GRANT SELECT, INSERT ON delivery_jobs TO deliveryhub_app;--> statement-breakpoint
GRANT UPDATE (status, confirmation_code_attempts, confirmation_code_locked_at, recipient_name, accepted_at, picked_up_at, in_transit_at, delivered_at, declined_at, updated_at) ON delivery_jobs TO deliveryhub_app;--> statement-breakpoint
GRANT SELECT, INSERT ON delivery_job_history TO deliveryhub_app;--> statement-breakpoint
ALTER POLICY "pos_sales_tenant_insert" ON "pos_sales" TO public WITH CHECK (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)
        AND status = 'completed' AND kitchen_status = 'received');--> statement-breakpoint
ALTER POLICY "pos_sales_tenant_update" ON "pos_sales" TO public USING (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) WITH CHECK (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
));