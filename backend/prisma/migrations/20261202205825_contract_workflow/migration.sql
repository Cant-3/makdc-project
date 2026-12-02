/*
  Warnings:

  - You are about to drop the column `ceo_reviewed_at` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `ceo_reviewed_by` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `document_data` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `document_name` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `document_type` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `manager_reviewed_at` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `manager_reviewed_by` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `submitted_by` on the `contracts` table. All the data in the column will be lost.
  - You are about to drop the column `contract_record_id` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the `contract_reviews` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "contract_reviews" DROP CONSTRAINT "contract_reviews_actor_id_fkey";

-- DropForeignKey
ALTER TABLE "contract_reviews" DROP CONSTRAINT "contract_reviews_contract_id_fkey";

-- DropForeignKey
ALTER TABLE "orders" DROP CONSTRAINT "orders_contract_record_id_fkey";

-- AlterTable
ALTER TABLE "contracts" DROP COLUMN "ceo_reviewed_at",
DROP COLUMN "ceo_reviewed_by",
DROP COLUMN "document_data",
DROP COLUMN "document_name",
DROP COLUMN "document_type",
DROP COLUMN "manager_reviewed_at",
DROP COLUMN "manager_reviewed_by",
DROP COLUMN "submitted_by",
ADD COLUMN     "attachment_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "attachments" JSONB,
ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'supply',
ADD COLUMN     "ceo_approved_at" TIMESTAMP(3),
ADD COLUMN     "ceo_approved_by" INTEGER,
ADD COLUMN     "checklist" JSONB,
ADD COLUMN     "conditions" TEXT,
ADD COLUMN     "credit_limit" DECIMAL(15,2),
ADD COLUMN     "customer_email" TEXT,
ADD COLUMN     "customer_phone" TEXT,
ADD COLUMN     "legal_analysis" TEXT,
ADD COLUMN     "manager_verified_at" TIMESTAMP(3),
ADD COLUMN     "manager_verified_by" INTEGER,
ADD COLUMN     "payment_terms_days" INTEGER,
ADD COLUMN     "recommendation" TEXT,
ADD COLUMN     "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "requested_by" INTEGER,
ADD COLUMN     "requested_by_name" TEXT,
ADD COLUMN     "return_reason" TEXT,
ADD COLUMN     "returned_at" TIMESTAMP(3),
ADD COLUMN     "returned_by" TEXT,
ADD COLUMN     "returned_to" TEXT,
ADD COLUMN     "risk_level" TEXT,
ADD COLUMN     "sent_to_manager_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "orders" DROP COLUMN "contract_record_id",
ADD COLUMN     "contract_id" INTEGER;

-- DropTable
DROP TABLE "contract_reviews";

-- CreateTable
CREATE TABLE "contract_events" (
    "id" SERIAL NOT NULL,
    "contract_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "actor_id" INTEGER,
    "actor_name" TEXT,
    "actor_role" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contract_events_contract_id_idx" ON "contract_events"("contract_id");

-- CreateIndex
CREATE INDEX "contracts_status_idx" ON "contracts"("status");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_events" ADD CONSTRAINT "contract_events_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
