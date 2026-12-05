-- 入金確認（フラグ・入金金額・確認日時）
ALTER TABLE "Order" ADD COLUMN "paidConfirmed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Order" ADD COLUMN "paidAmount" INTEGER;
ALTER TABLE "Order" ADD COLUMN "paidAt" TIMESTAMP(3);
UPDATE "Order" SET "paidConfirmed" = true WHERE "status" IN ('PAID','IN_PRODUCTION','PRODUCED','SHIPPED','DELIVERED');
