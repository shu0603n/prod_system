import { loadDesigns } from "./savedDesigns";

export type AdminOrder = {
  id: number | string;
  no: string;
  createdAt: string;
  customer: string;
  contact: string;
  product: string;
  qty: number;
  amount: number | null;
  deliveryDate: string;
  note: string;
  status: string;
  design: { id: string; summary: string; withText: string; noText: string; bgOnly: string; photoOnly: string } | null;
};

export const STATUS_LIST = [
  { key: "NEW", label: "新規", fg: "#1c4984", bg: "#eaf3fd" },
  { key: "DESIGN_CHECK", label: "デザイン確認中", fg: "#8a5a00", bg: "#fff4d6" },
  { key: "IN_PRODUCTION", label: "製作中", fg: "#126a3a", bg: "#dff6e8" },
  { key: "SHIPPED", label: "発送済み", fg: "#245da8", bg: "#d7e8fb" },
  { key: "CANCELED", label: "キャンセル", fg: "#c62d33", bg: "#fdeceb" },
] as const;

export const statusOf = (k: string) => STATUS_LIST.find((s) => s.key === k) ?? STATUS_LIST[0];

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
    customer: "",
    contact: "",
    product: "",
    qty: 1,
    amount: null,
    deliveryDate: "",
    note: "",
    status: "NEW",
    design: { id: d.id, summary: d.summary, withText: d.withText, noText: d.noText, bgOnly: d.bgOnly, photoOnly: d.photoOnly },
  }));
  return { orders: local, source: "local" };
}
