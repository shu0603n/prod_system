import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "../../../lib/adminRole";

/**
 * AWS Amplify のビルド（デプロイ）状況。直近のジョブ一覧を返す（管理者のみ）。
 * 実行環境（Amplify の SSR コンピュートロール）に amplify:ListJobs / amplify:GetJob の権限が必要。
 * アプリID・ブランチは環境変数 AMPLIFY_APP_ID / AMPLIFY_BRANCH で変更できる。
 */
const APP_ID = process.env.AMPLIFY_APP_ID || "d11nyfjjwn7ds6";
const BRANCH = process.env.AMPLIFY_BRANCH || "main";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method Not Allowed" });
  if (!(await requireAdmin(req, res))) return;
  try {
    const { AmplifyClient, ListJobsCommand } = await import("@aws-sdk/client-amplify");
    const client = new AmplifyClient({ region: process.env.AWS_REGION ?? "ap-northeast-1" });
    const out = await client.send(new ListJobsCommand({ appId: APP_ID, branchName: BRANCH, maxResults: 15 }));
    const jobs = (out.jobSummaries ?? []).map((j) => ({
      id: j.jobId ?? "",
      status: j.status ?? "",
      commitId: (j.commitId ?? "").slice(0, 7),
      message: (j.commitMessage ?? "").split("\n")[0].slice(0, 120),
      startedAt: j.startTime?.toISOString() ?? null,
      endedAt: j.endTime?.toISOString() ?? null,
    }));
    return res.status(200).json({ appId: APP_ID, branch: BRANCH, jobs });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "取得に失敗しました";
    const denied = /not authorized|AccessDenied|credentials/i.test(msg);
    return res.status(denied ? 403 : 502).json({
      error: denied
        ? "ビルド状況を取得する権限がありません。Amplify の SSR コンピュートロールに amplify:ListJobs の権限を付与してください。"
        : msg,
      detail: msg,
    });
  }
}
