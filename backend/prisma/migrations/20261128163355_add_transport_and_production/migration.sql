/*
  Warnings:

  - Added the required column `submitted_by_id` to the `department_reports` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "procurement_requests_asset_id_key";

-- AlterTable
ALTER TABLE "department_reports" ADD COLUMN     "submitted_by_id" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "available_qty" INTEGER DEFAULT 0,
ADD COLUMN     "estimated_ready_date" TIMESTAMP(3),
ADD COLUMN     "production_qty" INTEGER DEFAULT 0,
ADD COLUMN     "production_status" TEXT DEFAULT 'in-stock';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "grand_total" DECIMAL(15,2),
ADD COLUMN     "has_production_items" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "transport_fee" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "transport_fee_estimate" DECIMAL(15,2),
ADD COLUMN     "transport_fee_note" TEXT,
ADD COLUMN     "transport_fee_status" TEXT NOT NULL DEFAULT 'not-required';

-- CreateTable
CREATE TABLE "aggregated_reports" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "sourceReportIds" INTEGER[],
    "ceoAnalysis" TEXT,
    "ceoRecommendations" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aggregated_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitors" (
    "id" SERIAL NOT NULL,
    "ip_address" TEXT,
    "city" TEXT,
    "country" TEXT,
    "device_type" TEXT,
    "user_agent" TEXT,
    "visited_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transport_negotiations" (
    "id" SERIAL NOT NULL,
    "order_id" TEXT NOT NULL,
    "proposedBy" TEXT NOT NULL,
    "proposed_by_id" INTEGER,
    "amount" DECIMAL(15,2) NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transport_negotiations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transport_negotiations_order_id_idx" ON "transport_negotiations"("order_id");

-- CreateIndex
CREATE INDEX "transport_negotiations_proposedBy_idx" ON "transport_negotiations"("proposedBy");

-- AddForeignKey
ALTER TABLE "transport_negotiations" ADD CONSTRAINT "transport_negotiations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("order_id") ON DELETE CASCADE ON UPDATE CASCADE;
