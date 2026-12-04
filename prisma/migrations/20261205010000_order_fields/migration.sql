-- AlterTable
ALTER TABLE "Order" ADD COLUMN "contact" TEXT,
ADD COLUMN "productName" TEXT,
ADD COLUMN "amount" INTEGER,
ADD COLUMN "deliveryDate" TIMESTAMP(3),
ADD COLUMN "note" TEXT;
