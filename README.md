# ボトルメーカー (`/bottle-maker`)

URLパラメータでページの見た目をカスタマイズできます。

| パラメータ | 説明 | 例 |
|---|---|---|
| `color` | テキスト・ボタンの色 | `color=9b59b6` |
| `bgcolor` | 背景色（背景画像を非表示にして単色に変更） | `bgcolor=f0e6ff` |
| `title` | プレビューエリアのタイトル文字 | `title=完成イメージ` |

`#` はあり・なしどちらでも動作します。

例: `/bottle-maker?color=9b59b6&bgcolor=f0e6ff&title=完成イメージ`

---

# デプロイ

`npm install -g vercel`
`vercel --token <トークン>`
`vercel login`
`vercel`

# Prisma スキーマ (prisma/schema.prisma) を編集する

`prisma/schema.prisma`

# マイグレーション

`yarn prisma migrate dev --name add-image-to-option`

# Prisma Client の再生成

`yarn prisma generate`


---

## 構成と AWS 接続（後日対応）

Next.js + Prisma / RDS(PostgreSQL) / S3 / AWS Amplify 構成です。
現在は AWS 未接続でも動くようにしてあり、接続手順は **[docs/aws-setup.md](docs/aws-setup.md)** にまとめています。

- 環境変数は `.env`（git 管理・仮の値のみ）。本番の秘密値は Amplify の環境変数で上書き
- 管理者画面: `/admin`（ID/パスワードでログイン。`ADMIN_USER` / `ADMIN_PASSWORD`）
- ローカル起動: `yarn install && yarn db:deploy && yarn db:seed && yarn dev`
