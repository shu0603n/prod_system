# Lambda: oricham_product

AI画像生成を、Amplifyの約30秒の制限なしで実行するための関数です。
Amplify側のAPI（/api/ai-compose）が、IP制限・指示文の作成・署名トークンの発行を行い、
画面（ブラウザ）が、この関数のURLを直接呼びます（待ち時間は最大15分）。

## 作成手順（AWS CLI。リージョン ap-northeast-1）

```bash
# 1. 実行ロール（ログ出力用）
aws iam create-role --role-name oricham_product-role \
  --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
aws iam attach-role-policy --role-name oricham_product-role \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

# 2. 圧縮して関数を作成（Node.js 20、タイムアウト5分、メモリ512MB）
cd lambda/oricham_product && zip function.zip index.mjs && cd ../..
aws lambda create-function --function-name oricham_product --runtime nodejs20.x \
  --handler index.handler --timeout 300 --memory-size 512 \
  --role arn:aws:iam::<アカウントID>:role/oricham_product-role \
  --zip-file fileb://lambda/oricham_product/function.zip --region ap-northeast-1

# 3. 環境変数（キーはここで入力。チャット等には貼らない）
aws lambda update-function-configuration --function-name oricham_product --region ap-northeast-1 \
  --environment "Variables={OPENAI_API_KEY=<OpenAIのキー>,LAMBDA_SECRET=<ランダムな長い文字列>,ALLOWED_ORIGIN=https://main.d11nyfjjwn7ds6.amplifyapp.com}"

# 4. 関数URL（認証なし。署名トークンで保護）
aws lambda create-function-url-config --function-name oricham_product --auth-type NONE --region ap-northeast-1
aws lambda add-permission --function-name oricham_product --statement-id FunctionURLAllowPublicAccess \
  --action lambda:InvokeFunctionUrl --principal "*" --function-url-auth-type NONE --region ap-northeast-1
```

`LAMBDA_SECRET` は `openssl rand -hex 32` などで作ります。

## Amplifyの環境変数に追加して、再デプロイ

- `AI_LAMBDA_URL` … 手順4で表示された関数URL
- `LAMBDA_SECRET` … 手順3と同じ値

どちらかが未設定のあいだは、従来どおりAmplify内で生成します（30秒の制限あり）。

## 更新するとき

```bash
cd lambda/oricham_product && zip function.zip index.mjs && cd ../..
aws lambda update-function-code --function-name oricham_product --zip-file fileb://lambda/oricham_product/function.zip --region ap-northeast-1
```
