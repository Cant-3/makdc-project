ALTER TABLE "orders"
ADD COLUMN "contract_record_id" INTEGER;

ALTER TABLE "contracts"
ADD COLUMN "submitted_by" INTEGER,
ADD COLUMN "document_name" TEXT,
ADD COLUMN "document_type" TEXT,
ADD COLUMN "document_data" TEXT,
ADD COLUMN "manager_notes" TEXT,
ADD COLUMN "manager_reviewed_by" INTEGER,
ADD COLUMN "manager_reviewed_at" TIMESTAMP(3),
ADD COLUMN "ceo_notes" TEXT,
ADD COLUMN "ceo_reviewed_by" INTEGER,
ADD COLUMN "ceo_reviewed_at" TIMESTAMP(3);

CREATE TABLE "contract_reviews" (
    "id" SERIAL NOT NULL,
    "contract_id" INTEGER NOT NULL,
    "actor_id" INTEGER,
    "actor_role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "comments" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "contract_reviews_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "contract_reviews_contract_id_created_at_idx"
ON "contract_reviews"("contract_id", "created_at");

ALTER TABLE "orders"
ADD CONSTRAINT "orders_contract_record_id_fkey"
FOREIGN KEY ("contract_record_id") REFERENCES "contracts"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "contract_reviews"
ADD CONSTRAINT "contract_reviews_contract_id_fkey"
FOREIGN KEY ("contract_id") REFERENCES "contracts"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "contract_reviews"
ADD CONSTRAINT "contract_reviews_actor_id_fkey"
FOREIGN KEY ("actor_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
