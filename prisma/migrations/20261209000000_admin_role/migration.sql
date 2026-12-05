-- 管理者アカウントに「管理者権限」を追加（admin は常に管理者）
ALTER TABLE "AdminUser" ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false;
UPDATE "AdminUser" SET "isAdmin" = true WHERE "username" = 'admin';
