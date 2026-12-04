import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "./lib/adminAuth";

/**
 * 1) 海外IPのアクセス制限（既定: 日本のみ許可）
 *    国コードはホスティング側が付与するヘッダーから取得する:
 *      Vercel: x-vercel-ip-country / AWS Amplify(CloudFront): cloudfront-viewer-country
 *    ALLOWED_COUNTRIES（カンマ区切り, 例 "JP,US"）で変更、"*" で無効化。
 *    国コードが取れないとき（ローカル開発など）は許可する。
 * 2) /admin と /api/admin 配下は管理者ログイン必須（ログイン画面/APIは除く）
 */
function countryBlocked(req: NextRequest): boolean {
  const allowed = (process.env.ALLOWED_COUNTRIES ?? "JP")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (allowed.includes("*")) return false;
  const country = (req.headers.get("x-vercel-ip-country") ?? req.headers.get("cloudfront-viewer-country") ?? "").toUpperCase();
  if (!country || country === "XX") return false;
  return !allowed.includes(country);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (countryBlocked(req)) {
    return new NextResponse("Access from your region is not available.\nご利用の地域からはアクセスできません。", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }

  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");
  if (!isAdmin) return NextResponse.next();

  const open = ["/admin/login", "/api/admin/login", "/api/admin/logout", "/admin/forgot", "/api/admin/forgot", "/admin/reset", "/api/admin/reset"].includes(pathname);
  if (open) return NextResponse.next();

  const ok = await verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

// 静的ファイル（_next/static, 画像など）は除外。ページと API は全て対象
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
