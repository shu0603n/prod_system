import { useState } from "react";
import { ThemeProvider, createTheme, CssBaseline, Container, Box, Button, TextField, Typography, Alert } from "@mui/material";
import { useRouter } from "next/router";

import ProductSelection from "./ProductSelection";
import QuantityInput from "./QuantityInput";
import OptionsSelection from "./OptionsSelection";
import EstimateModal from "./EstimateModal";
import { options, products, type Option, type Order, type Product } from "../data/data";

/** 本数に応じた単価（トップページの見積もりと同じ計算） */
function getPrice(product: Product, qty: number) {
  const r = product.priceRanges;
  if (!r?.length) return 0;
  const hit = r.find((x) => qty >= x.minQuantity && (x.maxQuantity === null || qty <= x.maxQuantity));
  return (hit ?? r[r.length - 1]).price;
}
const optionsTotal = (o: Order) => o.options.reduce((s, x) => s + (x.id === 5 ? x.price : x.price * (o.quantity ?? 0)), 0);
const orderTotal = (o: Order) => (o.product ? getPrice(o.product, o.quantity ?? 0) * (o.quantity ?? 0) + optionsTotal(o) : 0);

/** 味(variety)の選択状態を行ごとに持てるよう、商品を複製して使う */
const cloneProducts = (): Product[] => products.map((p) => ({ ...p, varieties: p.varieties.map((v) => ({ ...v, selected: false })) }));
type Line = { catalog: Product[]; order: Order };
const newLine = (): Line => ({ catalog: cloneProducts(), order: { product: null, quantity: null, options: [] } });

/** 見積・注文の画面本体（トップページの見積もりと同じ画面・同じ料金・同じ入力制限。確認後そのまま注文できる） */
export type OrderPayload = { orderer: string; tel: string; postalCode: string; address: string; note: string; website: string; items: Record<string, unknown>[]; amount: number };
export type OrderResult = { ok: boolean; no?: string; error?: string };

export default function EstimateOrder({ submitOrder, onClose, embedded, designImages, night }: { submitOrder: (p: OrderPayload) => Promise<OrderResult>; onClose?: () => void; embedded?: boolean; night?: boolean; designImages?: { label: string; src: string }[] }) {
  const router = useRouter();
  const { main, light, dark } = router.query;
  // night=デザインメーカー内（ダーク×ゴールド）。指定がなければ従来どおり（/estimate など）
  const theme = night ? createTheme({
    palette: { mode: "dark", primary: { main: "#e8c36a", light: "#f3d98f", dark: "#c9a24a", contrastText: "#1a1408" }, background: { default: "#0d0d0f", paper: "#18181c" }, text: { primary: "#f4efe4", secondary: "#d7d1c6" } },
    typography: { fontFamily: "'Noto Sans JP', sans-serif" },
  }) : createTheme({
    palette: {
      primary: {
        main: typeof main === "string" ? `#${main}` : "#e91e63",
        light: typeof light === "string" ? `#${light}` : "#f48fb1",
        dark: typeof dark === "string" ? `#${dark}` : "#c2185b",
        contrastText: "#fff",
      },
    },
  });

  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [form, setForm] = useState({ orderer: "", tel: "", postalCode: "", address: "", note: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState<{ payload: OrderPayload; rows: { title: string; sub: string; price: number }[]; subtotal: number; tax: number } | null>(null);
  const orders = lines.map((l) => l.order);

  const patch = (i: number, p: Partial<Order>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, order: { ...l.order, ...p } } : l)));
  const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

  const handleCopyEstimate = async () => {
    const text = orders.map((o, i) => `【注文${i + 1}】\nボトル：${o.product?.name ?? "未選択"}\n数量：${o.quantity ? `${o.quantity}本` : "未入力"}\nオプション：${o.options.length ? o.options.map((x) => x.name).join(" / ") : "オプションなし"}`).join("\n\n");
    try { await navigator.clipboard.writeText(text); } catch { /* 無視 */ }
  };

  // 見積もりの有効条件（トップと同じ: ボトル選択・6本以上・味を選択）
  const valid = (o: Order) => !!o.product && (o.quantity ?? 0) > 5 && !!o.product.varieties?.some((v) => v.selected);

  const submit = async () => {
    setErr("");
    if (!form.orderer.trim()) return setErr("お名前・店名を入力してください");
    if (!form.tel.trim()) return setErr("電話番号を入力してください");
    const ready = orders.filter(valid);
    if (!ready.length) return setErr("ボトル・味・6本以上の本数を選択してください");
    setBusy(true);
    const subtotal = ready.reduce((s, o) => s + orderTotal(o), 0);
    const total = subtotal + Math.floor(subtotal * 0.1);
    const items = ready.map((o) => {
      const names = o.options.filter((x) => x.id !== 1).map((x) => x.name);
      const has = (w: string) => names.some((n) => n.includes(w));
      const pick = (w: string) => names.find((n) => n.includes(w)) ?? "";
      const v = o.product!.varieties.find((x) => x.selected)?.name;
      return { bottleType: `${o.product!.name}${v ? `（${v}）` : ""}`, quantity: o.quantity ?? 0, led: has("LED"), swarovski: has("スワロ"), neckLabel: pick("ネック"), capLabel: pick("キャップ"), acrylicKeychain: has("アクキー") || has("アクリル"), tablePop: has("ポップ") };
    });
    const detail = ready.map((o, i) => `【${i + 1}】${o.product!.name}（${o.product!.varieties.find((x) => x.selected)?.name}）${o.quantity}本 ／ ${o.options.filter((x) => x.id !== 1).map((x) => x.name).join("・") || "オプションなし"} ／ ${yen(orderTotal(o))}`).join("\n");
    const rows = ready.map((o) => ({ title: `${o.product!.name}（${o.product!.varieties.find((x) => x.selected)?.name}） ${o.quantity}本`, sub: o.options.filter((x) => x.id !== 1).map((x) => x.name).join("・") || "オプションなし", price: orderTotal(o) }));
    setPending({ rows, subtotal, tax: total - subtotal, payload: { ...form, items, amount: total, note: `${form.note ? form.note + "\n\n" : ""}【見積もり内容（税込 ${yen(total)}）】\n${detail}` } });
    setBusy(false);
    window.scrollTo?.({ top: 0 });
  };

  /** 確認画面で「確定」したときに送信 */
  const confirmSend = async () => {
    if (!pending) return;
    setBusy(true); setErr("");
    const j = await submitOrder(pending.payload).catch((): OrderResult => ({ ok: false }));
    if (j.ok) { setDone(j.no ?? ""); setPending(null); } else setErr(j.error ?? "送信できませんでした");
    setBusy(false);
  };

  const field = (k: keyof typeof form, label: string, props: Record<string, unknown> = {}) => (
    <TextField label={label} value={form[k]} onChange={(e) => setForm((p) => ({ ...p, [k]: e.target.value }))} fullWidth size="small" {...props} />
  );

  const orderForm = (
    <Box sx={{ mt: 3, display: "grid", gap: 2 }}>
      <Typography variant="h6" sx={{ fontWeight: "bold", color: "primary.main" }}>この内容で注文する</Typography>
      {field("orderer", "お名前・店名 *", { autoComplete: "name" })}
      {field("tel", "電話番号 *", { type: "tel", autoComplete: "tel" })}
      {field("postalCode", "郵便番号", { autoComplete: "postal-code" })}
      {field("address", "住所", { multiline: true, minRows: 2, autoComplete: "street-address" })}
      {field("note", "備考（ご要望・納期など）", { multiline: true, minRows: 2 })}
      <input tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} value={form.website} onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))} />
      {err && <Alert severity="error">{err}</Alert>}
      <Button variant="contained" size="large" disabled={busy} onClick={submit} sx={{ py: 1.5, fontWeight: "bold", borderRadius: 3, textTransform: "none" }}>{busy ? "確認中…" : "注文内容を確認する"}</Button>
    </Box>
  );

  return (
    <ThemeProvider theme={theme}>
      {!embedded && <CssBaseline />}
      <Container maxWidth="md">
        <Box sx={{ my: 4 }}>
          {done !== null ? (
            <Box sx={{ textAlign: "center", py: 8 }}>
              <Typography variant="h5" sx={{ fontWeight: "bold", mb: 1 }}>ご注文を受け付けました</Typography>
              <Typography color="text.secondary">受付番号: <b>{done}</b><br />担当者より確認のご連絡をいたします。</Typography>
              {onClose && <Button variant="contained" onClick={onClose} sx={{ mt: 3, borderRadius: 3, fontWeight: "bold" }}>閉じる</Button>}
            </Box>
          ) : pending ? (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: "bold", color: "primary.main" }}>ご注文内容の確認</Typography>
              <Typography variant="body2" color="text.secondary">内容をご確認のうえ、「この内容で注文を確定する」を押してください。</Typography>
              {designImages && designImages.length > 0 && (
                <Box>
                  <Typography sx={{ fontWeight: "bold", mb: 1 }}>■ デザイン</Typography>
                  <Box sx={{ display: "flex", gap: 1.5, overflowX: "auto", pb: 1 }}>
                    {designImages.map((d) => (
                      <Box key={d.label} sx={{ flex: "0 0 auto", width: 180, textAlign: "center" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={d.src} alt={d.label} style={{ width: "100%", borderRadius: 8, border: "1px solid #ddd", background: "#fafafa" }} />
                        <Typography variant="caption" color="text.secondary">{d.label}</Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
              <Box>
                <Typography sx={{ fontWeight: "bold", mb: 1 }}>■ ご注文内容</Typography>
                {pending.rows.map((r, i) => (
                  <Box key={i} sx={{ display: "flex", gap: 1, py: 1, borderBottom: "1px solid #eee" }}>
                    <Box sx={{ flex: 1 }}><Typography variant="body2" sx={{ fontWeight: "bold" }}>{r.title}</Typography><Typography variant="caption" color="text.secondary">{r.sub}</Typography></Box>
                    <Typography variant="body2">{yen(r.price)}</Typography>
                  </Box>
                ))}
                <Box sx={{ display: "flex", mt: 1 }}><Typography sx={{ flex: 1 }} variant="body2">小計</Typography><Typography variant="body2">{yen(pending.subtotal)}</Typography></Box>
                <Box sx={{ display: "flex" }}><Typography sx={{ flex: 1 }} variant="body2">消費税（10%）</Typography><Typography variant="body2">{yen(pending.tax)}</Typography></Box>
                <Box sx={{ display: "flex", mt: 0.5 }}><Typography sx={{ flex: 1, fontWeight: "bold" }}>合計（税込）</Typography><Typography sx={{ fontWeight: "bold", color: "primary.main", fontSize: 20 }}>{yen(pending.payload.amount)}</Typography></Box>
              </Box>
              <Box>
                <Typography sx={{ fontWeight: "bold", mb: 1 }}>■ ご注文者</Typography>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{pending.payload.orderer}{"\n"}TEL: {pending.payload.tel}{pending.payload.postalCode || pending.payload.address ? `\n〒${pending.payload.postalCode} ${pending.payload.address}` : ""}</Typography>
                {form.note && <Typography variant="body2" color="text.secondary" sx={{ mt: 1, whiteSpace: "pre-wrap" }}>備考: {form.note}</Typography>}
              </Box>
              {err && <Alert severity="error">{err}</Alert>}
              <Box sx={{ display: "flex", gap: 1.5 }}>
                <Button variant="outlined" disabled={busy} onClick={() => { setPending(null); setErr(""); }} sx={{ flex: 1, py: 1.5, borderRadius: 3, textTransform: "none", fontWeight: "bold" }}>修正する</Button>
                <Button variant="contained" disabled={busy} onClick={confirmSend} sx={{ flex: 2, py: 1.5, borderRadius: 3, textTransform: "none", fontWeight: "bold" }}>{busy ? "送信中…" : "この内容で注文を確定する"}</Button>
              </Box>
            </Box>
          ) : (
            <>
              {lines.map((l, i) => (
                <Box key={i}>
                  {lines.length > 1 && (
                    <Box sx={{ display: "flex", alignItems: "center", mt: 3 }}>
                      <Typography sx={{ fontWeight: "bold" }}>注文 {i + 1}</Typography>
                      <Box sx={{ flex: 1 }} />
                      <Button color="error" size="small" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>削除</Button>
                    </Box>
                  )}
                  <ProductSelection products={l.catalog} selectedProduct={l.order.product} onSelect={(product) => patch(i, { product })} />
                  <QuantityInput quantity={l.order.quantity} onChange={(quantity) => patch(i, { quantity: quantity ? Number(quantity) : null })} />
                  <OptionsSelection options={options} selectedOptions={l.order.options} onSelect={(o: Option[]) => patch(i, { options: o })} />
                </Box>
              ))}
              <Button fullWidth variant="outlined" disabled={lines.length >= 30} onClick={() => setLines((ls) => [...ls, newLine()])} sx={{ mt: 2, borderRadius: 3, textTransform: "none", fontWeight: "bold" }}>＋ ボトルを追加する</Button>
              <EstimateModal orders={orders} handleCopyEstimate={handleCopyEstimate} extra={orderForm} />
            </>
          )}
        </Box>
      </Container>
    </ThemeProvider>
  );
}
