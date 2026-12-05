-- 請求書（PDFのS3キー・税込合計・支払期限）
CREATE TABLE "Invoice" (
    "id" SERIAL NOT NULL,
    "no" TEXT NOT NULL,
    "orderId" INTEGER NOT NULL,
    "pdfKey" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "dueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Invoice_no_key" ON "Invoice"("no");
CREATE INDEX "Invoice_orderId_idx" ON "Invoice"("orderId");
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
