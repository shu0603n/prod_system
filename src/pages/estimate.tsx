import EstimateOrder from "../components/EstimateOrder";

/** 見積・注文ページ（トップの見積もりと同じ画面・料金。確認後そのまま注文できる） */
export default function EstimatePage() {
  return (
    <EstimateOrder
      submitOrder={async (p) => {
        const r = await fetch("/api/order-form", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
        const j = (await r.json().catch(() => ({}))) as { no?: string; error?: string };
        return { ok: r.ok, no: j.no, error: j.error };
      }}
    />
  );
}
