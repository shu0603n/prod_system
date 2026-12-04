-- 商品に「味（taste）」を追加、パラメータ一覧（カテゴリごとの値リスト）テーブルを追加
ALTER TABLE "Product" ADD COLUMN "taste" TEXT;

CREATE TABLE "ParameterList" (
    "category" TEXT NOT NULL,
    "values" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ParameterList_pkey" PRIMARY KEY ("category")
);
