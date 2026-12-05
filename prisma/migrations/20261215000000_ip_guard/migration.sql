-- AI利用記録にIPアドレス、IPの許可/ブロックリスト、管理画面の設定
ALTER TABLE "AiUsage" ADD COLUMN "ip" TEXT;
CREATE INDEX "AiUsage_ip_createdAt_idx" ON "AiUsage"("ip", "createdAt");

CREATE TABLE "IpRule" (
    "id" SERIAL NOT NULL,
    "ip" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT,
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IpRule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IpRule_ip_key" ON "IpRule"("ip");
CREATE INDEX "IpRule_kind_idx" ON "IpRule"("kind");

CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);
