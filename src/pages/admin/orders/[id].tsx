import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import AdminLayout, { IconSvg } from "../../../components/admin/AdminLayout";
import { DesignImage, GuideSwitch } from "../../../components/admin/DesignImage";
import OrderForm, { toInput, type OrderInput } from "../../../components/admin/OrderForm";
import { STATUS_LIST, statusOf, type AdminOrder } from "../../../lib/adminOrders";
import { makeZip } from "../../../lib/zip";

const IMAGES = [
  ["photoOnly", "素材（オリジナル）", "jpg"],
  ["bgOnly", "素材（背景除去）", "png"],
  ["noText", "文字無し", "jpg"],
  ["withText", "文字あり", "jpg"],
] as const;

export default function OrderDetail() {
  const router = useRouter();
  const id = Number(router.query.id);
  const [o, setO] = useState<AdminOrder | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "none">("loading");
  const [msg, setMsg] = useState("");
  const [guide, setGuide] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isFinite(id)) return;
    const r = await fetch(`/api/admin/orders?id=${id}`).catch(() => null);
    const row = r?.ok ? ((await r.json()) as { orders: AdminOrder[] }).orders[0] : undefined;
    setO(row ?? null);
    setState(row ? "ok" : "none");
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async (v: OrderInput) => {
    const r = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...v }),
    });
    setMsg(r.ok ? "保存しました" : ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "保存できませんでした");
    if (r.ok) await load();
  };
  const downloadAll = async () => {
    if (!o?.design) return;
    const d = o.design;
    try {
      const files = await Promise.all(
        IMAGES.map(async ([k, label, ext]) => {
          const r = await fetch(d[k]);
          if (!r.ok) throw new Error(label);
          return { name: `${o.no}-${label}.${ext}`, data: new Uint8Array(await r.arrayBuffer()) };
        }),
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(makeZip(files));
      a.download = `${o.no}-画像.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch {
      setMsg("まとめてダウンロードできませんでした。各画像のダウンロードボタンをお使いください");
    }
  };
  const del = async () => {
    if (!o || !window.confirm(`${o.no} を削除しますか？（画像も削除されます）`)) return;
    const r = await fetch(`/api/admin/orders?id=${id}`, { method: "DELETE" });
    if (r.ok) router.replace("/admin/orders");
    else setMsg("削除できませんでした");
  };

  const st = o ? statusOf(o.status) : null;
  return (
    <AdminLayout
      title={o ? `注文詳細 ${o.no}` : "注文詳細"}
      crumb="注文管理表 / 詳細"
      actions={<><Link href="/admin/orders" className="adm-btn">一覧へ戻る</Link>{o && <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={del}><IconSvg kind="del" /></button>}</>}
    >
      {state === "loading" && <p>読み込み中…</p>}
      {state === "none" && <p>注文が見つかりません（DBに接続できない、または削除済みです）。</p>}
      {o && st && (
        <>
          {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16 }}>{msg}</div>}
          <section className="adm-card" style={{ padding: 20, marginBottom: 16 }} aria-label="進行状況">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <h2 className="adm-h2" style={{ margin: 0 }}>{o.no}</h2>
              <span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span>
              <span style={{ fontSize: 12, color: "#77878f" }}>注文日: {new Date(o.createdAt).toLocaleString("ja-JP")}</span>
            </div>
            {o.status !== "CANCELED" ? (
              <ol aria-label="ステータスの進行" style={{ listStyle: "none", display: "flex", gap: 0, margin: "18px 0 4px", padding: 0, overflowX: "auto" }}>
                {STATUS_LIST.filter((x) => x.key !== "CANCELED").map((x, i, arr) => {
                  const cur = arr.findIndex((y) => y.key === o.status);
                  const done = i < cur, on = i === cur;
                  return (
                    <li key={x.key} aria-current={on ? "step" : undefined} style={{ flex: "1 0 88px", textAlign: "center", position: "relative", fontSize: 12, color: on ? "#1c4984" : done ? "#126a3a" : "#9caeb8", fontWeight: on ? 800 : 600 }}>
                      <div style={{ height: 4, background: i <= cur ? (on ? "#3385f0" : "#12a05c") : "#e5edf1", marginBottom: 8 }} />
                      <span aria-hidden>{done ? "✓ " : on ? "● " : ""}</span>{x.label}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p style={{ margin: "14px 0 0", color: "#c62d33", fontWeight: 700 }}>この注文はキャンセルされました{o.cancelReason ? `（${o.cancelReason}）` : ""}</p>
            )}
            <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 14, margin: "18px 0 0" }}>
              {([
                ["注文者", o.customer || "-"],
                ["顧客", o.customerId ? <Link key="c" href={`/admin/customers/${o.customerId}`} style={{ color: "#3385f0", fontWeight: 700 }}>{o.customerAccount}</Link> : "未紐づけ"],
                ["ボトル", o.items.length ? <div key="b">{o.items.map((x, i) => <div key={i}>{x.bottleType || "（種類なし）"} × {x.quantity}本</div>)}{o.items.length > 1 && <div style={{ color: "#77878f", fontWeight: 400 }}>合計 {o.qty}本</div>}</div> : `${o.qty}本`],
                ["金額", o.amount === null ? "-" : `¥${o.amount.toLocaleString("ja-JP")}`],
                ["請求書", o.invoiceUrl ? <a key="i" href={o.invoiceUrl} target="_blank" rel="noreferrer" style={{ color: "#3385f0", fontWeight: 700 }}>{o.invoiceNo}（PDF）</a> : "未発行"],
                ["入金", o.paidConfirmed ? `確認済${o.paidAmount !== null ? ` ¥${o.paidAmount.toLocaleString("ja-JP")}` : ""}` : "未確認"],
                ["追跡番号", o.trackingNo || "-"],
              ] as [string, React.ReactNode][]).map(([k, v]) => <div key={k}><dt style={{ fontSize: 11, color: "#77878f" }}>{k}</dt><dd style={{ margin: "2px 0 0", fontSize: 14, fontWeight: 600 }}>{v}</dd></div>)}
            </dl>
          </section>
          <div className="adm-card" style={{ padding: 20, marginBottom: 16 }}>
            <OrderForm
              key={JSON.stringify(toInput(o))}
              initial={toInput(o)}
              submitLabel="保存する"
              onSubmit={save}
            />
          </div>
          <div className="adm-card" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h2 className="adm-h2">デザイン画像</h2>
              {o.design && <GuideSwitch on={guide} setOn={setGuide} />}
            </div>
            {o.design ? (
              <>
                <div style={{ fontSize: 12, color: "#77878f", marginBottom: 12 }}>文字: {o.design.summary || "（なし）"}</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 14 }}>
                  {IMAGES.map(([k, label, ext]) => (
                    <figure key={k} style={{ margin: 0 }}>
                      <DesignImage src={o.design?.[k]} alt={label} guide={guide} />
                      <figcaption style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, marginTop: 6 }}>
                        <b>{label}</b>
                        <a href={o.design?.[k]} download={`${o.no}-${label}.${ext}`} className="adm-btn sm pri">ダウンロード</a>
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <div style={{ display: "flex", justifyContent: "center", marginTop: 20 }}>
                  <button className="adm-btn pri" onClick={downloadAll} style={{ minWidth: 260 }}>画像をまとめてダウンロード（ZIP）</button>
                </div>
              </>
            ) : (
              <p style={{ color: "#77878f", fontSize: 13 }}>デザイン画像は登録されていません（手動で追加した注文です）。</p>
            )}
          </div>
          <section className="adm-card" style={{ padding: 20, marginTop: 24 }} aria-labelledby="hist">
            <h2 id="hist" className="adm-h2">ステータスの履歴</h2>
            {o.history.length === 0 ? <p style={{ fontSize: 13, color: "#77878f" }}>まだ履歴はありません</p> : (
              <ol style={{ margin: "12px 0 0", paddingLeft: 18, display: "grid", gap: 6, fontSize: 13 }}>
                {o.history.map((h, i) => {
                  const lab = (k: string) => STATUS_LIST.find((x) => x.key === k)?.label ?? k;
                  return <li key={i}><span style={{ color: "#77878f" }}>{h.at.replace(/-/g, "/")}</span>　{h.from ? `${lab(h.from)} → ` : ""}<b>{lab(h.to)}</b>{h.note && <span style={{ color: "#77878f" }}>（{h.note}）</span>}</li>;
                })}
              </ol>
            )}
          </section>
        </>
      )}
    </AdminLayout>
  );
}
