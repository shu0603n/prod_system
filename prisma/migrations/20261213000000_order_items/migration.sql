-- 注文の明細（ボトル種類・本数・仕様を複数設定）。既存の注文は1行の明細に移す
CREATE TABLE "OrderItem" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "bottleType" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "led" BOOLEAN NOT NULL DEFAULT false,
    "swarovski" BOOLEAN NOT NULL DEFAULT false,
    "neckLabel" TEXT,
    "capLabel" TEXT,
    "acrylicKeychain" BOOLEAN NOT NULL DEFAULT false,
    "tablePop" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "OrderItem" ("orderId", "sort", "bottleType", "quantity", "led", "swarovski", "neckLabel", "capLabel", "acrylicKeychain", "tablePop")
SELECT "id", 0, "bottleType", COALESCE("quantity", 0), "led", "swarovski", "neckLabel", "capLabel", "acrylicKeychain", "tablePop"
FROM "Order" WHERE "bottleType" IS NOT NULL OR COALESCE("quantity", 0) > 0;
