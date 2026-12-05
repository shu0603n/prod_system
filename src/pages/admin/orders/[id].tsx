import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import AdminLayout, { IconSvg } from "../../../components/admin/AdminLayout";
import OrderForm, { toInput, type OrderInput } from "../../../components/admin/OrderForm";
import { STATUS_LIST, statusOf, type AdminOrder } from "../../../lib/adminOrders";
import { makeZip } from "../../../lib/zip";

const IMAGES = [
  ["withText", "文字あり", "jpg"],
  ["noText", "文字なし", "jpg"],
  ["bgOnly", "背景のみ", "jpg"],
  ["photoOnly", "素材のみ（透過）", "png"],
] as const;

export default function OrderDetail() {
  const router = useRouter();
  const id = Number(router.query.id);
  const [o, setO] = useState<AdminOrder | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "none">("loading");
  const [msg, setMsg] = useState("");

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
          <div className="adm-card" style={{ padding: 20, marginBottom: 16 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
              <h2 className="adm-h2" style={{ margin: 0 }}>{o.no}</h2>
              <span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span>
              <span style={{ fontSize: 12, color: "#77878f" }}>注文日: {new Date(o.createdAt).toLocaleString("ja-JP")}</span>
            </div>
            <OrderForm
              key={JSON.stringify(toInput(o))}
              initial={toInput(o)}
              submitLabel="保存する"
              onSubmit={save}
            />
          </div>
          <div className="adm-card" style={{ padding: 20 }}>
            <h2 className="adm-h2">デザイン画像</h2>
            {o.design ? (
              <>
                <div style={{ fontSize: 12, color: "#77878f", marginBottom: 12 }}>文字: {o.design.summary || "（なし）"}</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 14 }}>
                  {IMAGES.map(([k, label, ext]) => (
                    <figure key={k} style={{ margin: 0 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={o.design?.[k]} alt={label} style={{ width: "100%", display: "block", borderRadius: 8, border: "1px solid #dbe6eb", background: "repeating-conic-gradient(#eef3f6 0 25%,#fff 0 50%) 0 0/16px 16px" }} />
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
