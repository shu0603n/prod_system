# AWS 接続手順書（後日対応）

構成: **Next.js + Prisma / DB = RDS(PostgreSQL) / 画像 = S3 / ホスティング = AWS Amplify**

> 現在は AWS に接続できないため、コードは「AWS 接続前でも動く」状態で作ってあります（下の「現状」参照）。
> AWS が使えるようになったら、この手順を上から実施すれば切り替わります。

---

## 0. 現状（実装済み / AWS待ち）

| 項目 | 現状 | AWS接続後にやること |
|---|---|---|
| DBスキーマ | Prisma（PostgreSQL）・マイグレーション・seed 実装済み。ローカルPostgreSQLで動作確認済み | RDS に `migrate deploy` と `db seed` を実行（§2） |
| DB未接続時の挙動 | `/api/products` は seed と同じ静的データで応答。`/design` の保存はブラウザ内に仮保存 | RDS 接続後は自動でDBを使う（コード変更なし） |
| 画像保存 | `STORAGE_DRIVER=local`（`.data/uploads/`）。S3ドライバ実装済み | `STORAGE_DRIVER=s3` と `S3_BUCKET` を設定（§3） |
| 管理者画面 | `/admin` は ID/パスワードのログイン必須（署名付きCookie、8時間） | 本番の ADMIN_* 環境変数を設定（§4） |
| ホスティング | Vercel（GitHub Actions）で動作中。`amplify.yml` を用意済み | Amplify に移行（§5）。完了後 `.github/workflows/deploy-production.yml` を削除 |

---

## 1. RDS（PostgreSQL）

1. RDS で **PostgreSQL 16** を作成（DB名: `oricham` など）。
2. 接続方式を決める（**重要**）:
   - Amplify Hosting の SSR 実行環境は、構成によっては VPC 内の private な RDS に直接接続できません。**着手前に Amplify の最新ドキュメントで「SSR から VPC 内リソースへの接続可否」を確認**してください。
   - 直接接続できない場合の選択肢:
     - (A) RDS を `Publicly accessible` にし、セキュリティグループ・SSL必須・強いパスワードで保護する（簡単だが非推奨）
     - (B) VPC 内の Lambda / API Gateway（または ECS）経由で DB にアクセスする構成に変更
     - (C) Amplify ではなく VPC 接続できる実行環境（ECS/App Runner 等）にホスティングを変更
3. セキュリティグループ: インバウンド `5432` を、接続元（Amplify の送信元 / 自分の作業用IP）のみ許可。
4. `DATABASE_URL` を組み立てる:
   ```
   postgresql://<user>:<password>@<RDSエンドポイント>:5432/oricham?schema=public&sslmode=require
   ```
   パスワードに記号がある場合は URL エンコードする。

## 2. マイグレーション / 初期データ

接続できる環境（自分のPCや踏み台）から実行:

```bash
export DATABASE_URL='postgresql://...'   # §1 の接続文字列
yarn install
npx prisma migrate deploy   # テーブル作成（prisma/migrations を適用）
npx prisma db seed          # 商品・オプションの初期データ投入（何度実行しても重複しない）
```

スキーマを変更したとき（開発時）:

```bash
yarn db:migrate -- --name <変更内容>   # マイグレーション作成（git にコミット）
```

## 3. S3（画像保存）

1. バケット作成（例: `oricham-prod-designs`）。**パブリックアクセスは全ブロック**のまま。
   - 画像は管理画面からのみ見られる設計です（署名付きURL、有効5分）。
   - ブラウザから直接 S3 にアクセスしないので CORS 設定は不要。
2. IAM ポリシー（Amplify の **コンピュートロール**にアタッチ）:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
       "Resource": "arn:aws:s3:::oricham-prod-designs/designs/*"
     }]
   }
   ```
   アクセスキーは発行しない（ロールの権限で動く）。ローカルで S3 を試すときだけ `.env.local` に `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` を書く（`.env.local` は git 管理外）。
3. 環境変数: `STORAGE_DRIVER=s3`, `S3_BUCKET=oricham-prod-designs`, `AWS_REGION=ap-northeast-1`。
4. （任意）ライフサイクルルールで古い画像を低頻度ストレージへ移行。

## 4. 環境変数

`.env` は **git 管理**する運用です。**本物の秘密値は `.env` に書かず**、Amplify コンソール（アプリ設定 → 環境変数）で上書きします。

| 変数 | 本番での値 |
|---|---|
| `DATABASE_URL` | §1 の接続文字列 |
| `STORAGE_DRIVER` | `s3` |
| `S3_BUCKET` / `AWS_REGION` | §3 |
| `ADMIN_USER` / `ADMIN_PASSWORD` | 管理者のID・強いパスワード（`.env` の仮値から**必ず変更**） |
| `ADMIN_SESSION_SECRET` | 32文字以上のランダム文字列（例: `openssl rand -base64 32`） |
| `OPENAI_API_KEY` | （任意）設定すると背景のAI生成が有効 |

`amplify.yml` がこれらを `.env.production` に書き出します（Amplify の SSR は、ビルド時に書き出さないと環境変数を実行時に読めないため）。変数を増やしたら `amplify.yml` の `grep -E` にも追加してください。

## 5. Amplify Hosting

1. Amplify → 新規アプリ → GitHub の `shu0603n/prod_system`（`main`）を接続。
2. フレームワークは Next.js (SSR) が自動検出される。ビルド設定はリポジトリの `amplify.yml` が使われる。
3. コンピュートロール（§3 の IAM ポリシー付き）を設定。
4. §4 の環境変数を登録 → デプロイ。
5. 動作確認:
   - `/api/products` が 200（`X-Data-Source: seed` ヘッダが**付かない**＝DBから取得できている）
   - `/admin` → ログイン画面 → ログイン後に管理画面が開く
   - `/design` で「画像を保存」→ `/admin` の「保存されたデザイン（DB・S3）」に表示される
6. 問題なければ Vercel を停止し、`.github/workflows/deploy-production.yml` を削除。
7. Prisma は `schema.prisma` の `binaryTargets` に `rhel-openssl-3.0.x`（Amplify 用）を指定済み。

## 6. セキュリティ上の注意

- **`.env` を git 管理するため、リポジトリがプライベートであること、本物の秘密値を入れないことを徹底。** 誤ってコミットした場合は値を即ローテーションする。
- `/api/designs`（画像保存）は誰でも呼べる公開APIです。1枚3MB・形式チェック済みですが、本番では **AWS WAF のレート制限**を推奨。
- 管理者ログインは DB の `AdminUser` テーブル（scrypt ハッシュ）で照合。初回は `npm run db:seed` が `ADMIN_USER`/`ADMIN_PASSWORD` から最初の1件を作成し、以降は `/admin/users` で追加・パスワード変更・削除できる。DB 未接続または未登録の間は環境変数の1組でログイン可。権限ロールや SSO が必要になったら Amazon Cognito への置き換えを検討。ログインは同一IPで15分10回までに制限（インスタンス単位。本番は WAF のレート制限も併用）。
- RDS は自動バックアップ・削除保護を有効にする。

## 7. ローカル開発

```bash
# PostgreSQL を用意（例: docker）
docker run -d --name oricham-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=oricham -p 5432:5432 postgres:16

yarn install            # postinstall で prisma generate
yarn db:deploy          # マイグレーション適用
yarn db:seed            # 初期データ
yarn dev                # http://localhost:3000
```

管理者画面: http://localhost:3000/admin （`.env` の `ADMIN_USER` / `ADMIN_PASSWORD`）
画像は `.data/uploads/` に保存される（git 管理外）。

## 8. 主なファイル

| ファイル | 役割 |
|---|---|
| `prisma/schema.prisma` / `prisma/migrations/` / `prisma/seed.ts` | DB定義・マイグレーション・初期データ |
| `src/lib/storage.ts` | 画像保存（local / s3 切り替え） |
| `src/lib/adminAuth.ts` / `src/middleware.ts` | 管理者認証（署名付きCookie）・`/admin` 保護 |
| `src/pages/api/designs.ts` | 「画像を保存」の受け口（4種の画像を保存して DB 登録） |
| `src/pages/api/admin/*` | 管理者専用API（ログイン・デザイン一覧/削除・注文一覧・画像配信） |
| `amplify.yml` | Amplify ビルド設定 |

## 海外IPのアクセス制限

- アプリ側（`src/middleware.ts`）で、国コードが `ALLOWED_COUNTRIES`（既定 `JP`）以外のアクセスを 403 にする。国コードは `x-vercel-ip-country`（Vercel）/ `cloudfront-viewer-country`（Amplify=CloudFront）ヘッダーから取得。取得できない場合（ローカル開発等）は許可。
- Amplify で `CloudFront-Viewer-Country` がアプリに届かない場合は、コンソールのカスタムヘッダー/ポリシー設定を確認する。
- 本番ではアプリ側に加え、**AWS WAF の Geo match ルール**（Amplify Hosting の Firewall 設定、または CloudFront Geographic restrictions）で日本以外をブロックすると、アプリに届く前に遮断できて確実。
- VPN・プロキシ経由の海外/国内IP偽装までは防げない。
