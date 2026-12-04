// ビルド時に本番DBへマイグレーション＋初期データ投入を行う（DATABASE_URL が本番DBのときだけ）。
// DBに届かない等で失敗してもビルドは止めない（サイトはDB無しのフォールバックで動く）。
const { spawnSync } = require("node:child_process");

const url = process.env.DATABASE_URL || "";
if (!url || /@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.log("[migrate] ローカルDBのためスキップ");
  process.exit(0);
}
for (const args of [["prisma", "migrate", "deploy"], ["prisma", "db", "seed"]]) {
  const r = spawnSync("npx", args, { stdio: "inherit", env: process.env });
  if (r.status !== 0) {
    console.warn(`[migrate] 「${args.join(" ")}」に失敗しました（ビルドは続行します）`);
    break;
  }
}
