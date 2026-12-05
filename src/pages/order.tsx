import { useEffect, useState } from "react";
import Head from "next/head";
import { emptyItem, type ItemInput } from "../lib/orderItems";

type Opts = Record<string, string[]>;
type Liff = { init: (o: { liffId: string }) => Promise<void>; isLoggedIn: () => boolean; login: () => void; getIDToken: () => string | null; getDecodedIDToken: () => { name?: string } | null };

const C = { bg: "#f5f7fa", card: "#fff", line: "#dbe3ea", text: "#1d2a33", sub: "#6b7c88", accent: "#06c755" };
const inp: React.CSSProperties = { width: "100%", minHeight: 46, padding: "10px 12px", border: `1px solid ${C.line}`, borderRadius: 10, fontSize: 16, background: "#fff", color: C.text, boxSizing: "border-box", fontFamily: "inherit" };
const lab: React.CSSProperties = { display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: C.sub };

/** 注文フォーム（公開）。LINE のリッチメニューから LIFF で開くと、友達の顧客情報に紐づいて登録される */
export default function OrderFormPage() {
  const [opts, setOpts] = useState<Opts>({});
  const [v, setV] = useState<Record<string, string>>({ orderer: "", storeName: "", tel: "", postalCode: "", address: "", paymentMethod: "", shippingMethod: "", receiptName: "", note: "", designNumber: "", website: "" });
  const [items, setItems] = useState<ItemInput[]>([emptyItem()]);
  const setItem = (i: number, patch: Partial<ItemInput>) => setItems((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const [idToken, setIdToken] = useState("");
  const [lineOn, setLineOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ no: string } | null>(null);
  const set = (k: string, val: string) => setV((p) => ({ ...p, [k]: val }));

  useEffect(() => {
    void (async () => {
      const j = (await fetch("/api/order-form").then((r) => r.json()).catch(() => ({}))) as { options?: Opts; liffId?: string };
      setOpts(j.options ?? {});
      if (!j.liffId) return;
      // LINE のアプリ内ブラウザ（LIFF）で開かれたとき: ログインしてIDトークンを取得
      await new Promise<void>((ok) => {
        const s = document.createElement("script");
        s.src = "https://static.line-scdn.net/liff/edge/2/sdk.js";
        s.onload = () => ok();
        s.onerror = () => ok();
        document.head.appendChild(s);
      });
      const liff = (window as unknown as { liff?: Liff }).liff;
      if (!liff) return;
      try {
        await liff.init({ liffId: j.liffId });
        if (!liff.isLoggedIn()) return liff.login();
        setIdToken(liff.getIDToken() ?? "");
        setLineOn(true);
        const name = liff.getDecodedIDToken()?.name;
        if (name) setV((p) => (p.orderer ? p : { ...p, orderer: name }));
      } catch {
        /* LIFF が使えない環境では通常の注文として登録 */
      }
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/order-form", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, items, idToken }) });
    const j = (await r.json().catch(() => ({}))) as { no?: string; error?: string };
    if (r.ok) setDone({ no: j.no ?? "" }); else setErr(j.error ?? "送信できませんでした");
    setBusy(false);
  };

  const select = (k: string, label: string, list: string[] = []) => (
    <label style={lab}>{label}
      <select style={inp} value={v[k]} onChange={(e) => set(k, e.target.value)}>
        <option value="">選択してください</option>
        {list.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
  const text = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label style={lab}>{label}<input style={inp} value={v[k]} onChange={(e) => set(k, e.target.value)} {...props} /></label>
  );

  return (
    <>
      <Head><title>ご注文フォーム</title><meta name="viewport" content="width=device-width, initial-scale=1" /></Head>
      <style>{"body{margin:0;background:#f5f7fa}"}</style>
      <main style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'Noto Sans JP',system-ui,sans-serif", padding: "20px 14px 60px" }}>
        <div style={{ maxWidth: 560, margin: "0 auto" }}>
          <h1 style={{ fontSize: 22, margin: "8px 0 4px" }}>ご注文フォーム</h1>
          <p style={{ margin: "0 0 16px", fontSize: 13, color: C.sub }}>必要事項を入力して送信してください。{lineOn && <b style={{ color: C.accent }}>（LINEアカウントと連携済み）</b>}</p>
          {done ? (
            <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 24, textAlign: "center" }}>
              <h2 style={{ margin: "0 0 8px" }}>ご注文を受け付けました</h2>
              <p style={{ margin: 0, color: C.sub }}>受付番号: <b style={{ color: C.text }}>{done.no}</b><br />担当者より確認のご連絡をいたします。</p>
            </div>
          ) : (
            <form onSubmit={submit} style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18, display: "grid", gap: 16 }}>
              {text("orderer", "お名前・店名 *", { required: true, autoComplete: "name" })}
              {text("tel", "電話番号 *", { required: true, type: "tel", autoComplete: "tel", inputMode: "tel" })}
              {text("storeName", "店名（お名前と別の場合）")}
              {text("postalCode", "郵便番号", { autoComplete: "postal-code", inputMode: "numeric" })}
              <label style={lab}>住所<textarea style={{ ...inp, minHeight: 72 }} value={v.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" /></label>
              <hr style={{ border: 0, borderTop: `1px solid ${C.line}`, width: "100%" }} />
              <fieldset style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 12 }}>
                <legend style={{ ...lab, padding: 0, marginBottom: 8 }}>ご注文内容（ボトルを複数選べます）</legend>
                {items.map((it, i) => (
                  <div key={i} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, display: "grid", gap: 12, background: "#fbfcfd" }}>
                    <div style={{ display: "flex", alignItems: "center" }}><b style={{ fontSize: 14 }}>ボトル {i + 1}</b><span style={{ flex: 1 }} />{items.length > 1 && <button type="button" onClick={() => setItems((p) => p.filter((_, j) => j !== i))} style={{ border: 0, background: "none", color: "#c62d33", fontSize: 13, cursor: "pointer" }}>削除</button>}</div>
                    <label style={lab}>ボトル種類 *
                      <select style={inp} required value={it.bottleType} onChange={(e) => setItem(i, { bottleType: e.target.value })}><option value="">選択してください</option>{(opts.bottle_type ?? []).map((o) => <option key={o} value={o}>{o}</option>)}</select>
                    </label>
                    <label style={lab}>本数 *<input style={inp} type="number" required min={1} inputMode="numeric" value={it.quantity || ""} onChange={(e) => setItem(i, { quantity: Number(e.target.value) || 0 })} /></label>
                    <label style={lab}>ネックシール<select style={inp} value={it.neckLabel} onChange={(e) => setItem(i, { neckLabel: e.target.value })}><option value="">選択してください</option>{(opts.neck_label ?? []).map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                    <label style={lab}>キャップシール<select style={inp} value={it.capLabel} onChange={(e) => setItem(i, { capLabel: e.target.value })}><option value="">選択してください</option>{(opts.cap_label ?? []).map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
                    <div style={{ display: "grid", gap: 8 }}>
                      <span style={lab}>オプション</span>
                      {([["led", "LED"], ["swarovski", "スワロ"], ["acrylicKeychain", "アクキー"], ["tablePop", "卓上ポップ"]] as const).map(([k, l]) => (
                        <label key={k} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15 }}><input type="checkbox" style={{ width: 20, height: 20 }} checked={it[k]} onChange={(e) => setItem(i, { [k]: e.target.checked })} />{l}</label>
                      ))}
                    </div>
                  </div>
                ))}
                <button type="button" onClick={() => setItems((p) => [...p, emptyItem()])} disabled={items.length >= 30} style={{ minHeight: 44, border: `1px dashed ${C.accent}`, borderRadius: 10, background: "#fff", color: C.accent, fontWeight: 800, fontSize: 15, cursor: "pointer" }}>＋ ボトルを追加する</button>
                <p style={{ margin: 0, fontSize: 13, color: C.sub }}>合計 <b style={{ color: C.text }}>{items.reduce((n, i) => n + i.quantity, 0)}本</b></p>
              </fieldset>
              {select("paymentMethod", "支払い方法", opts.payment_method)}
              {select("shippingMethod", "配送方法", opts.shipping_method)}
              {text("receiptName", "領収書の宛名（必要な場合）")}
              <label style={lab}>備考<textarea style={{ ...inp, minHeight: 88 }} value={v.note} onChange={(e) => set("note", e.target.value)} placeholder="ご要望・納期など" /></label>
              <input tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} value={v.website} onChange={(e) => set("website", e.target.value)} />
              {err && <p role="alert" style={{ margin: 0, color: "#c62d33", fontSize: 14 }}>{err}</p>}
              <button type="submit" disabled={busy} style={{ minHeight: 52, border: 0, borderRadius: 12, background: C.accent, color: "#fff", fontSize: 17, fontWeight: 800, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>{busy ? "送信中…" : "注文を送信する"}</button>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
