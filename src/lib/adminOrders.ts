import { loadDesigns } from "./savedDesigns";
import type { ItemInput } from "./orderItems";

export type AdminOrder = {
  id: number | string;
  no: string;
  createdAt: string;
  status: string;
  design: { id: string; summary: string; withText: string; noText: string; bgOnly: string; photoOnly: string } | null;
  designNumber: string;
  media: string;
  customer: string; // 注文者（自由入力）
  customerId: number | null; // 紐づけた顧客（アカウント）
  customerAccount: string; // 紐づけた顧客のアカウント名
  customerInfo: { name: string; storeName: string; tel: string; postalCode: string; address: string } | null; // 紐づけた顧客の情報（請求書などの自動入力用）
  orderDate: string; // yyyy-mm-dd（未入力なら空）
  orderCount: number; // 発注回数（同じアカウント名の注文数）
  printer: string;
  printMethod: string;
  bottleType: string;
  qty: number;
  led: boolean;
  swarovski: boolean;
  neckLabel: string;
  capLabel: string;
  acrylicKeychain: boolean;
  tablePop: boolean;
  paymentMethod: string;
  shippingMethod: string;
  amount: number | null;
  postalCode: string;
  address: string;
  storeName: string;
  tel: string;
  personalName: string;
  receiptName: string;
  note: string; // 備考
  paidConfirmed: boolean; // 入金確認フラグ
  paidAmount: number | null; // 入金金額（任意）
  productionStartedAt: string; // 制作開始日（yyyy-mm-dd）
  producedAt: string; // 制作完了日
  shippedAt: string; // 発送日
  trackingNo: string; // 追跡番号
  deliveredAt: string; // 納品日
  cancelReason: string; // キャンセル理由
  history: { from: string; to: string; note: string; at: string }[]; // ステータスの履歴（詳細のみ）
  invoiceDueAt: string; // 最新の請求書の支払期限（yyyy-mm-dd）
  invoiceTotal: number | null; // 最新の請求書の税込合計
  items: ItemInput[]; // 明細（ボトル種類・本数・仕様を複数）
  invoiceNo: string; // 最新の請求書番号
  invoiceUrl: string; // 最新の請求書PDF
  files: { entry: string; name: string; url: string }[]; // その他ファイル（S3）
};

/** 元の注文管理表（prod_crm）と同じステータスの流れ */
export const STATUS_LIST = [
  { key: "CONSULT", label: "見積相談", fg: "#6a2c91", bg: "#f1e7fb" }, // 注文の前（見積・相談の依頼）
  { key: "NEW", label: "注文", fg: "#1c4984", bg: "#eaf3fd" },
  { key: "INVOICE_SENT", label: "入金待ち", fg: "#8a5a00", bg: "#fff4d6" },
  { key: "PAID", label: "入金確認済", fg: "#7a4a00", bg: "#ffe8c2" },
  { key: "IN_PRODUCTION", label: "制作中", fg: "#126a3a", bg: "#dff6e8" },
  { key: "PRODUCED", label: "制作完了", fg: "#0f5d57", bg: "#d4f3ef" },
  { key: "SHIPPED", label: "発送済", fg: "#245da8", bg: "#d7e8fb" },
  { key: "DELIVERED", label: "納品完了", fg: "#4a3a9a", bg: "#e8e3fb" },
  { key: "CANCELED", label: "キャンセル", fg: "#c62d33", bg: "#fdeceb" },
] as const;

/** 選択式の項目の選択肢（prod_crm と同じ） */
export const ORDER_OPTIONS = {
  media: ["LINE", "Instagram", "個人"],
  printer: ["武藤", "沖"],
  printMethod: ["彫刻", "ラベル"],
  bottleType: ["バーロワマンゴー","バーロワレモン","バーロワストロベリー","バーロワピーチ","バーロワグリーンアップル","バーロワライチ","リステルピーチ","リステルライチ","リステルパイン","リステルラズベリー","リステルマスカット","リステル青リンゴ","金箔マンズゴールド","プロヴェットブリュット","プロヴェットロゼ","モマンドールドライ","モマンドールアイス","モマンドールロゼ","モーヴレッドグレープ","モーヴアップル","モーヴホワイトグレープ","ドゥックドモンターニュ","デリカロゼ"],
  neckLabel: ["デフォ", "金", "銀", "ロゼ", "ネックリボン"],
  capLabel: ["なし","金","銀","黒","白","パスピン","パクブル","ピンク","赤","紫","青","緑","黄","オレンジ","パステル紫","ブロンズ","ショッキングピンク"],
  paymentMethod: ["振込", "代引", "自社", "月請求"],
  shippingMethod: ["佐川", "自社"],
} as const;

/** 注文管理表の列（元の表と同じ順番） */
export const ORDER_COLUMNS: { key: keyof AdminOrder | "status"; label: string; kind?: "select" | "customer" | "files" | "bool" | "text" | "number" | "date" | "readonly" | "textarea" }[] = [
  { key: "designNumber", label: "デザイン番号", kind: "text" },
  { key: "status", label: "ステータス" },
  { key: "media", label: "媒体", kind: "select" },
  { key: "customer", label: "注文者", kind: "text" },
  { key: "customerId", label: "顧客（アカウント）", kind: "customer" },
  { key: "orderDate", label: "注文日", kind: "date" },
  { key: "orderCount", label: "発注回数", kind: "readonly" },
  { key: "printer", label: "印刷機", kind: "select" },
  { key: "printMethod", label: "印刷方式", kind: "select" },
  { key: "bottleType", label: "ボトル種類", kind: "text" },
  { key: "qty", label: "本数", kind: "number" },
  { key: "led", label: "LED", kind: "bool" },
  { key: "swarovski", label: "スワロ", kind: "bool" },
  { key: "neckLabel", label: "ネックシール", kind: "text" },
  { key: "capLabel", label: "キャップシール", kind: "text" },
  { key: "acrylicKeychain", label: "アクキー", kind: "bool" },
  { key: "tablePop", label: "卓上ポップ", kind: "bool" },
  { key: "paymentMethod", label: "支払い方法", kind: "select" },
  { key: "shippingMethod", label: "配送方法", kind: "select" },
  { key: "amount", label: "金額", kind: "number" },
  { key: "paidConfirmed", label: "入金確認", kind: "bool" },
  { key: "paidAmount", label: "入金金額", kind: "number" },
  { key: "productionStartedAt", label: "制作開始日", kind: "date" },
  { key: "producedAt", label: "制作完了日", kind: "date" },
  { key: "shippedAt", label: "発送日", kind: "date" },
  { key: "trackingNo", label: "追跡番号", kind: "text" },
  { key: "deliveredAt", label: "納品日", kind: "date" },
  { key: "cancelReason", label: "キャンセル理由", kind: "text" },
  { key: "postalCode", label: "郵便番号", kind: "text" },
  { key: "address", label: "住所", kind: "textarea" },
  { key: "storeName", label: "店名", kind: "text" },
  { key: "tel", label: "TEL", kind: "text" },
  { key: "personalName", label: "個人名", kind: "text" },
  { key: "receiptName", label: "領収書宛名", kind: "text" },
  { key: "note", label: "備考", kind: "textarea" },
  { key: "files", label: "その他ファイル", kind: "files" },
];

export const statusOf = (k: string) => STATUS_LIST.find((s) => s.key === k) ?? STATUS_LIST[1];

/** 注文管理表のデータ取得。DBに繋がらないときは、このブラウザに仮保存した注文（デザイン）を表示する */
export async function fetchOrders(): Promise<{ orders: AdminOrder[]; source: "server" | "local" }> {
  try {
    const r = await fetch("/api/admin/orders");
    if (r.ok) return { orders: ((await r.json()) as { orders: AdminOrder[] }).orders, source: "server" };
  } catch {
    /* DB未接続 */
  }
  const local = loadDesigns().map<AdminOrder>((d, i) => ({
    id: d.id,
    no: `L-${String(i + 1).padStart(4, "0")}`,
    createdAt: d.createdAt,
    customer: "", customerId: null, customerAccount: "", customerInfo: null, items: [], paidConfirmed: false, paidAmount: null, productionStartedAt: "", producedAt: "", shippedAt: "", trackingNo: "", deliveredAt: "", cancelReason: "", history: [], invoiceDueAt: "", invoiceTotal: null, invoiceNo: "", invoiceUrl: "", files: [],
    designNumber: "", media: "", orderDate: "", orderCount: 1, printer: "", printMethod: "", bottleType: "",
    qty: 1,
    led: false, swarovski: false, neckLabel: "", capLabel: "", acrylicKeychain: false, tablePop: false,
    paymentMethod: "", shippingMethod: "", amount: null, postalCode: "", address: "", storeName: "", tel: "", personalName: "", receiptName: "", note: "",
    status: "NEW",
    design: { id: d.id, summary: d.summary, withText: d.withText, noText: d.noText, bgOnly: d.bgOnly, photoOnly: d.photoOnly },
  }));
  return { orders: local, source: "local" };
}
