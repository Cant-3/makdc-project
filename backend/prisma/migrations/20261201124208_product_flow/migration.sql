-- AlterTable
ALTER TABLE "production_batches" ADD COLUMN     "flow_id" INTEGER;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "flow_stage" TEXT NOT NULL DEFAULT 'LISTED';

-- CreateTable
CREATE TABLE "product_flows" (
    "id" SERIAL NOT NULL,
    "flow_no" TEXT NOT NULL,
    "product_id" INTEGER NOT NULL,
    "target_qty" DOUBLE PRECISION NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'AWAITING_PROCUREMENT',
    "sales_notes" TEXT,
    "procurement_notes" TEXT,
    "production_notes" TEXT,
    "reject_reason" TEXT,
    "quantity_produced" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "quantity_good" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "quantity_damaged" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "quantity_received" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_by_id" INTEGER NOT NULL,
    "created_by_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_flows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_flow_materials" (
    "id" SERIAL NOT NULL,
    "flow_id" INTEGER NOT NULL,
    "material_id" INTEGER NOT NULL,
    "quantity_issued" DOUBLE PRECISION NOT NULL,
    "quantity_used" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "quantity_returned" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_flow_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_flow_history" (
    "id" SERIAL NOT NULL,
    "flow_id" INTEGER NOT NULL,
    "from_stage" TEXT,
    "to_stage" TEXT NOT NULL,
    "actor_id" INTEGER NOT NULL,
    "actor_name" TEXT NOT NULL,
    "actor_role" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_flow_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_flows_flow_no_key" ON "product_flows"("flow_no");

-- CreateIndex
CREATE INDEX "product_flows_stage_idx" ON "product_flows"("stage");

-- CreateIndex
CREATE INDEX "product_flows_product_id_idx" ON "product_flows"("product_id");

-- CreateIndex
CREATE INDEX "product_flow_materials_material_id_idx" ON "product_flow_materials"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_flow_materials_flow_id_material_id_key" ON "product_flow_materials"("flow_id", "material_id");

-- CreateIndex
CREATE INDEX "product_flow_history_flow_id_idx" ON "product_flow_history"("flow_id");

-- CreateIndex
CREATE INDEX "production_batches_flow_id_idx" ON "production_batches"("flow_id");

-- AddForeignKey
ALTER TABLE "production_batches" ADD CONSTRAINT "production_batches_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "product_flows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_flows" ADD CONSTRAINT "product_flows_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_flow_materials" ADD CONSTRAINT "product_flow_materials_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "product_flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_flow_materials" ADD CONSTRAINT "product_flow_materials_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "raw_materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_flow_history" ADD CONSTRAINT "product_flow_history_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "product_flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;
