/**
 * 画像ストレージ。STORAGE_DRIVER で切り替え:
 *   local … .data/uploads/ に保存（AWS未接続の開発用）
 *   s3    … S3 バケットに保存（AWS接続後。実行ロールの権限で動くためキー不要）
 */
import fs from "node:fs/promises";
import path from "node:path";

export type Stored = { key: string };

const driver = () => (process.env.STORAGE_DRIVER === "s3" ? "s3" : "local");
const LOCAL_DIR = path.join(process.cwd(), ".data", "uploads");

async function s3() {
  const { S3Client } = await import("@aws-sdk/client-s3");
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("S3_BUCKET が未設定です");
  return { client: new S3Client({ region: process.env.AWS_REGION ?? "ap-northeast-1" }), bucket };
}

export function safeKey(key: string): string {
  const k = key.replace(/\\/g, "/");
  if (k.includes("..") || k.startsWith("/") || !/^[\w\-./]+$/.test(k)) throw new Error("invalid key");
  return k;
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const k = safeKey(key);
  if (driver() === "s3") {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const { client, bucket } = await s3();
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: k, Body: body, ContentType: contentType }));
    return;
  }
  const file = path.join(LOCAL_DIR, k);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, body);
}

export async function deleteObject(key: string): Promise<void> {
  const k = safeKey(key);
  if (driver() === "s3") {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const { client, bucket } = await s3();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: k }));
    return;
  }
  await fs.rm(path.join(LOCAL_DIR, k), { force: true });
}

/** 管理画面で表示するURL。s3: 署名付きURL(5分) / local: 管理者専用の配信API */
export async function viewUrl(key: string): Promise<string> {
  const k = safeKey(key);
  if (driver() === "s3") {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const { client, bucket } = await s3();
    return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: k }), { expiresIn: 300 });
  }
  return `/api/admin/files?key=${encodeURIComponent(k)}`;
}

export async function readLocal(key: string): Promise<Buffer> {
  return fs.readFile(path.join(LOCAL_DIR, safeKey(key)));
}

export const storageDriver = driver;
