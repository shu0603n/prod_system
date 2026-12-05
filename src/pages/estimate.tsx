import { useEffect, useMemo, useState } from "react";
import Head from "next/head";

type Range = { minQuantity: number; maxQuantity: number | null; price: number };
type Product = { id: number; name: string; priceRanges: Range[]; varieties?: { name: string }[]; sortId: number };
type Option = { id: number; name: string; price: number; unit?: string | null };
type Line = { productId: number | null; quantity: number; optionIds: number[] };

const C = { bg: "#f5f7fa", card: "#fff", line: "#dbe3ea", text: "#1d2a33", sub: "#6b7c88", accent: "#d81b60" };
const inp: React.CSSProperties = { width: "100%", minHeight: 46, padding: "10px 12px", border: `1px solid ${C.line}`, borderRadius: 10, fontSize: 16, background: "#fff", color: C.text, boxSizing: "border-box", fontFamily: "inherit" };
const lab: React.CSSProperties = { display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: C.sub };
const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

/** 本数に応じた単価（該当なしは末尾の価格） */
function unitPrice(ranges: Range[], qty: number) {
  if (!ranges?.length) return 0;
  const r = ranges.find((x) => qty >= x.minQuantity && (x.maxQuantity === null || qty <= x.maxQuantity));
  return (r ?? ranges[ranges.length - 1]).price;
}
/** id 5 のオプションは数量を掛けない（既存の見積ページと同じ） */
const optCost = (o: Option, qty: number) => (o.id === 5 ? o.price : o.price * qty);

/** 見積・注文ページ（トップページの見積もりのページ版）。見積もりを確認し、そのまま注文できる */
export default function EstimatePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [lines, setLines] = useState<Line[]>([{ productId: null, quantity: 1, optionIds: [] }]);
  const [form, setForm] = useState({ orderer: "", tel: "", postalCode: "", address: "", note: "", website: "" });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/products").then((r) => r.json()).then((j: { products?: Product[]; options?: Option[] }) => {
      setProducts(j.products ?? []);
      setOptions((j.options ?? []).filter((o) => o.price > 0 || o.id !== 1));
    }).catch(() => undefined).finally(() => setLoaded(true));
  }, []);

  const setLine = (i: number, p: Partial<Line>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const calc = useMemo(() => lines.map((l) => {
    const p = products.find((x) => x.id === l.productId);
    if (!p) return { unit: 0, productTotal: 0, optTotal: 0, total: 0 };
    const unit = unitPrice(p.priceRanges, l.quantity);
    const productTotal = unit * l.quantity;
    const optTotal = options.filter((o) => l.optionIds.includes(o.id)).reduce((s, o) => s + optCost(o, l.quantity), 0);
    return { unit, productTotal, optTotal, total: productTotal + optTotal };
  }), [lines, products, options]);
  const subtotal = calc.reduce((s, c) => s + c.total, 0);
  const tax = Math.floor(subtotal * 0.1);
  const total = subtotal + tax;
  const ready = lines.some((l) => l.productId && l.quantity >= 1);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return setErr("ボトルを1つ以上選択してください");
    setBusy(true); setErr("");
    const items = lines.filter((l) => l.productId && l.quantity >= 1).map((l) => {
      const names = options.filter((o) => l.optionIds.includes(o.id)).map((o) => o.name);
      const has = (w: string) => names.some((n) => n.includes(w));
      const pick = (w: string) => names.find((n) => n.includes(w)) ?? "";
      return { bottleType: products.find((p) => p.id === l.productId)?.name ?? "", quantity: l.quantity, led: has("LED"), swarovski: has("スワロ"), neckLabel: pick("ネック"), capLabel: pick("キャップ"), acrylicKeychain: has("アクキー") || has("アクリル"), tablePop: has("ポップ") };
    });
    const optText = lines.map((l, i) => {
      const p = products.find((x) => x.id === l.productId);
      if (!p) return "";
      return `【${i + 1}】${p.name} ${l.quantity}本 ／ ${options.filter((o) => l.optionIds.includes(o.id)).map((o) => o.name).join("・") || "オプションなし"} ／ ${yen(calc[i].total)}`;
    }).filter(Boolean).join("\n");
    const r = await fetch("/api/order-form", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, items, amount: total, note: `${form.note ? form.note + "\n\n" : ""}【見積もり内容（税込 ${yen(total)}）】\n${optText}` }) });
    const j = (await r.json().catch(() => ({}))) as { no?: string; error?: string };
    if (r.ok) setDone(j.no ?? ""); else setErr(j.error ?? "送信できませんでした");
    setBusy(false);
  };
  const f = (k: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label style={lab}>{label}<input style={inp} value={form[k]} onChange={(e) => setForm((p) => ({ ...p, [k]: e.target.value }))} {...props} /></label>
  );

  return (
    <>
      <Head><title>お見積り・ご注文</title><meta name="viewport" content="width=device-width, initial-scale=1" /></Head>
      <style>{"body{margin:0;background:#f5f7fa}"}</style>
      <main style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'Noto Sans JP',system-ui,sans-serif", padding: "20px 14px 60px" }}>
        <div style={{ maxWidth: 640, margin: "0 auto" }}>
          <h1 style={{ fontSize: 22, margin: "8px 0 4px" }}>お見積り・ご注文</h1>
          <p style={{ margin: "0 0 16px", fontSize: 13, color: C.sub }}>ボトル・本数・オプションを選ぶと金額が計算されます。そのままご注文もいただけます。</p>
          {done !== null ? (
            <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 24, textAlign: "center" }}>
              <h2 style={{ margin: "0 0 8px" }}>ご注文を受け付けました</h2>
              <p style={{ margin: 0, color: C.sub }}>受付番号: <b style={{ color: C.text }}>{done}</b><br />担当者より確認のご連絡をいたします。</p>
            </div>
          ) : !loaded ? <p style={{ color: C.sub }}>読み込み中です…</p> : (
            <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
              {lines.map((l, i) => {
                const p = products.find((x) => x.id === l.productId);
                return (
                  <section key={i} style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16, display: "grid", gap: 14 }}>
                    <div style={{ display: "flex", alignItems: "center" }}><b>注文 {i + 1}</b><span style={{ flex: 1 }} />{lines.length > 1 && <button type="button" onClick={() => setLines((x) => x.filter((_, j) => j !== i))} style={{ border: 0, background: "none", color: "#c62d33", cursor: "pointer" }}>削除</button>}</div>
                    <label style={lab}>① ボトルを選択
                      <select style={inp} value={l.productId ?? ""} onChange={(e) => setLine(i, { productId: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">選択してください</option>
                        {products.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    </label>
                    {p && p.priceRanges.length > 0 && (
                      <table style={{ borderCollapse: "collapse", fontSize: 13, width: "100%" }}><tbody>
                        {p.priceRanges.map((r, k) => (
                          <tr key={k} style={{ background: unitPrice(p.priceRanges, l.quantity) === r.price && l.quantity >= r.minQuantity ? "#fde7ef" : undefined }}>
                            <td style={{ padding: "4px 8px", border: `1px solid ${C.line}` }}>{r.minQuantity}本{r.maxQuantity === null ? "〜" : `〜${r.maxQuantity}本`}</td>
                            <td style={{ padding: "4px 8px", border: `1px solid ${C.line}`, textAlign: "right" }}>{yen(r.price)} / 本</td>
                          </tr>
                        ))}
                      </tbody></table>
                    )}
                    <label style={lab}>② 本数<input style={inp} type="number" min={1} inputMode="numeric" value={l.quantity || ""} onChange={(e) => setLine(i, { quantity: Math.max(0, Math.min(100000, Number(e.target.value) || 0)) })} /></label>
                    <div style={{ display: "grid", gap: 8 }}>
                      <span style={lab}>③ オプション</span>
                      {options.map((o) => (
                        <label key={o.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15 }}>
                          <input type="checkbox" style={{ width: 20, height: 20 }} checked={l.optionIds.includes(o.id)} onChange={(e) => setLine(i, { optionIds: e.target.checked ? [...l.optionIds, o.id] : l.optionIds.filter((x) => x !== o.id) })} />
                          <span style={{ flex: 1 }}>{o.name}</span><span style={{ color: C.sub, fontSize: 13 }}>{yen(o.price)}{o.id === 5 ? "（一括）" : ` / ${o.unit ?? "本"}`}</span>
                        </label>
                      ))}
                    </div>
                    {p && (
                      <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10, fontSize: 14, display: "grid", gap: 4 }}>
                        <div style={{ display: "flex" }}><span style={{ flex: 1 }}>ボトル {yen(calc[i].unit)} × {l.quantity}本</span><span>{yen(calc[i].productTotal)}</span></div>
                        <div style={{ display: "flex" }}><span style={{ flex: 1 }}>オプション</span><span>{yen(calc[i].optTotal)}</span></div>
                        <div style={{ display: "flex", fontWeight: 800 }}><span style={{ flex: 1 }}>小計</span><span>{yen(calc[i].total)}</span></div>
                      </div>
                    )}
                  </section>
                );
              })}
              <button type="button" onClick={() => setLines((x) => [...x, { productId: null, quantity: 1, optionIds: [] }])} disabled={lines.length >= 30} style={{ minHeight: 44, border: `1px dashed ${C.accent}`, borderRadius: 10, background: "#fff", color: C.accent, fontWeight: 800, fontSize: 15, cursor: "pointer" }}>＋ ボトルを追加する</button>

              <section style={{ background: C.card, border: `2px solid ${C.accent}`, borderRadius: 14, padding: 16, display: "grid", gap: 6 }}>
                <div style={{ display: "flex" }}><span style={{ flex: 1 }}>小計</span><span>{yen(subtotal)}</span></div>
                <div style={{ display: "flex" }}><span style={{ flex: 1 }}>消費税（10%）</span><span>{yen(tax)}</span></div>
                <div style={{ display: "flex", fontSize: 22, fontWeight: 800, color: C.accent }}><span style={{ flex: 1 }}>合計（税込）</span><span>{yen(total)}</span></div>
              </section>

              <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16, display: "grid", gap: 14 }}>
                <b>ご注文者情報</b>
                {f("orderer", "お名前・店名 *", { required: true, autoComplete: "name" })}
                {f("tel", "電話番号 *", { required: true, type: "tel", autoComplete: "tel", inputMode: "tel" })}
                {f("postalCode", "郵便番号", { autoComplete: "postal-code", inputMode: "numeric" })}
                <label style={lab}>住所<textarea style={{ ...inp, minHeight: 72 }} value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} autoComplete="street-address" /></label>
                <label style={lab}>備考<textarea style={{ ...inp, minHeight: 72 }} value={form.note} onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))} placeholder="ご要望・納期など" /></label>
                <input tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} value={form.website} onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))} />
                {err && <p role="alert" style={{ margin: 0, color: "#c62d33", fontSize: 14 }}>{err}</p>}
                <button type="submit" disabled={busy || !ready} style={{ minHeight: 52, border: 0, borderRadius: 12, background: C.accent, color: "#fff", fontSize: 17, fontWeight: 800, cursor: "pointer", opacity: busy || !ready ? 0.5 : 1 }}>{busy ? "送信中…" : "この内容で注文する"}</button>
              </section>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
