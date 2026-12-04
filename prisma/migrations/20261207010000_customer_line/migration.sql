-- 顧客にLINEのuserIdを追加（友達登録・LIFFからの注文の紐づけ用）
ALTER TABLE "Customer" ADD COLUMN "lineUserId" TEXT;
CREATE UNIQUE INDEX "Customer_lineUserId_key" ON "Customer"("lineUserId");
