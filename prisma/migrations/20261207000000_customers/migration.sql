-- 顧客（アカウント）テーブルを追加し、注文に顧客ID・その他ファイル（S3キー）を追加
CREATE TABLE "Customer" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "storeName" TEXT,
    "tel" TEXT,
    "postalCode" TEXT,
    "address" TEXT,
    "media" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Order" ADD COLUMN "customerId" INTEGER;
ALTER TABLE "Order" ADD COLUMN "otherFiles" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Order" ADD CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
