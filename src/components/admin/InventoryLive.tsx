import { useCallback, useEffect, useState } from "react";
import AdminLayout, { IconSvg } from "./AdminLayout";
import { ORDER_OPTIONS } from "../../lib/adminOrders";

type Item = { id: number; name: string; stock: number; reorderPoint: number; incoming: number; arrivals: { date: string; qty: number }[] };
type Line = { itemId: number; name: string; qty: number; unitCost: number | null };
type Purchase = { id: number; supplierName: string; status: string; note: string; expectedAt: string; receivedAt: string; createdAt: string; lines: Line[] };
type Ord = { id: number; no: string; orderer: string; bottleType: string; qty: number; status: string; allocated: number; items: { bottleType: string; qty: number }[] };
type Move = { id: number; name: string; delta: number; reason: string; note: string; orderId: number | null; purchaseId: number | null; at: string };
type Draft = { itemId: string; qty: string; unitCost: string };

const PST: Record<string, { label: string; fg: string; bg: string }> = {
  ORDERED: { label: "発注済み", fg: "#1c4984", bg: "#eaf3fd" },
  RECEIVED: { label: "入荷済み", fg: "#126a3a", bg: "#dff6e8" },
  CANCELED: { label: "キャンセル", fg: "#c62d33", bg: "#fdeceb" },
};

/** 在庫管理（本番）: 在庫 / 仕入れ（発注→入荷）/ 注文の引当 */
export default function InventoryLive() {
  const [tab, setTab] = useState<"stock" | "purchase" | "history" | "order">("stock");
  const [items, setItems] = useState<Item[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [orders, setOrders] = useState<Ord[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [hf, setHf] = useState({ item: "", supplier: "", status: "", from: "", to: "" });
  const [hv, setHv] = useState<"orders" | "moves">("orders");
  const [state, setState] = useState<"loading" | "ok" | "ng">("loading");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [newName, setNewName] = useState("");
  const [form, setForm] = useState<{ supplierName: string; expectedAt: string; note: string; lines: Draft[] } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/inventory").catch(() => null);
    if (!r?.ok) return setState("ng");
    const j = (await r.json()) as { items: Item[]; purchases: Purchase[]; orders: Ord[]; moves: Move[] };
    setMoves(j.moves);
    setItems(j.items); setPurchases(j.purchases); setOrders(j.orders); setState("ok");
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (body: Record<string, unknown>, done?: string): Promise<boolean> => {
    const r = await fetch("/api/admin/inventory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    setOk(r.ok); setMsg(r.ok ? done ?? "" : j.error ?? "失敗しました");
    await load();
    return r.ok;
  };
  const adjust = async (i: Item) => {
    const v = window.prompt(`${i.name} の在庫を増減します（例: 10 / -3）。現在 ${i.stock}本`, "");
    if (v === null || !v.trim()) return;
    await act({ action: "adjust", id: i.id, delta: Number(v), note: "手動の調整" }, "在庫を更新しました");
  };
  const low = items.filter((i) => i.stock < i.reorderPoint);
  const state_ = (i: Item) => (i.stock === 0 ? { label: "欠品", fg: "#c62d33", bg: "#fdeceb" } : i.stock < i.reorderPoint ? { label: "不足", fg: "#8a5a00", bg: "#fff4d6" } : { label: "十分", fg: "#126a3a", bg: "#dff6e8" });
  const missing = ORDER_OPTIONS.bottleType.filter((n) => !items.some((i) => i.name === n));

  const draftFromLow = () => setForm({ supplierName: "", expectedAt: "", note: "", lines: low.map((i) => ({ itemId: String(i.id), qty: String(Math.max(1, i.reorderPoint * 2 - i.stock - i.incoming)), unitCost: "" })) });
  const inp: React.CSSProperties = { height: 36, padding: "0 8px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 13, background: "#fff", fontFamily: "inherit" };
  const tabBtn = (k: typeof tab, label: string, n?: number) => (
    <button role="tab" aria-selected={tab === k} className={`adm-tab${tab === k ? " on" : ""}`} onClick={() => setTab(k)}>{label}{n ? <span className="adm-badge">{n}</span> : null}</button>
  );

  return (
    <AdminLayout title="在庫管理" crumb="在庫管理" actions={<button className="adm-btn" onClick={load}>再取得</button>}>
      {(msg || state === "ng") && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: state === "ng" || !ok ? "#fdeceb" : "#e6f6ee", color: state === "ng" || !ok ? "#c62d33" : "#126a3a" }}>{state === "ng" ? "データベースに接続できません" : msg}</div>}
      <div className="adm-stats" style={{ marginBottom: 20 }}>
        {[["品目数", `${items.length}種`], ["在庫の合計", `${items.reduce((s, i) => s + i.stock, 0)}本`], ["発注点を下回る品目", `${low.length}種`], ["入荷待ち", `${items.reduce((s, i) => s + i.incoming, 0)}本`]].map(([l, v]) => (
          <div key={l} className="adm-stat"><div style={{ fontSize: 14, fontWeight: 700 }}>{l}</div><div style={{ fontSize: 30, fontWeight: 800, marginTop: 10 }}>{v}</div></div>
        ))}
      </div>
      <div className="adm-tabs" role="tablist">{tabBtn("stock", "在庫")}{tabBtn("purchase", "仕入れ", purchases.filter((p) => p.status === "ORDERED").length)}{tabBtn("history", "発注履歴")}{tabBtn("order", "注文の引当", orders.filter((o) => o.allocated === 0).length)}</div>

      {tab === "stock" && (
        <>
          <div style={{ display: "flex", gap: 8, margin: "14px 0", flexWrap: "wrap" }}>
            <input style={{ ...inp, minWidth: 220 }} list="bt" placeholder="品目名（ボトル種類）" aria-label="追加する品目" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <datalist id="bt">{missing.map((n) => <option key={n} value={n} />)}</datalist>
            <button className="adm-btn pri" disabled={!newName.trim()} onClick={async () => (await act({ action: "addItems", name: newName }, "品目を追加しました")) && setNewName("")}>品目を追加</button>
            {missing.length > 0 && <button className="adm-btn" onClick={() => act({ action: "addItems", names: missing }, `${missing.length}品目を追加しました`)}>ボトル種類をまとめて登録（{missing.length}）</button>}
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="adm-table">
              <thead><tr>{["品目", "在庫", "状態", "発注点", "入荷待ち", "入荷予定日", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
              <tbody>
                {items.map((i) => {
                  const st = state_(i);
                  return (
                    <tr key={i.id}>
                      <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{i.name}</td>
                      <td>{i.stock}本</td>
                      <td><span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span></td>
                      <td><input type="number" min={0} aria-label={`${i.name}の発注点`} defaultValue={i.reorderPoint} style={{ ...inp, width: 80, height: 32 }} onBlur={(e) => Number(e.target.value) !== i.reorderPoint && act({ action: "updateItem", id: i.id, reorderPoint: e.target.value }, "発注点を更新しました")} /></td>
                      <td>{i.incoming ? `${i.incoming}本` : "-"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{i.arrivals.length ? i.arrivals.map((a, k) => <div key={k}>{a.date ? a.date.replace(/-/g, "/") : "未定"}（{a.qty}本）</div>) : "-"}</td>
                      <td><div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button className="adm-btn sm" onClick={() => adjust(i)}>入出庫</button>
                        <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => window.confirm(`${i.name} を削除しますか？`) && act({ action: "deleteItem", id: i.id }, "削除しました")}><IconSvg kind="del" /></button>
                      </div></td>
                    </tr>
                  );
                })}
                {state === "ok" && items.length === 0 && <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>品目がありません。「ボトル種類をまとめて登録」で、パラメータのボトル種類から作れます</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "purchase" && (
        <div style={{ marginTop: 14 }}>
          {!form ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="adm-btn pri" disabled={items.length === 0} onClick={() => setForm({ supplierName: "", expectedAt: "", note: "", lines: [{ itemId: "", qty: "", unitCost: "" }] })}>仕入れを登録</button>
              <button className="adm-btn" disabled={low.length === 0} onClick={draftFromLow}>不足分から作成（{low.length}品目）</button>
            </div>
          ) : (
            <section className="adm-card" style={{ padding: 16, display: "grid", gap: 10 }}>
              <h2 className="adm-h2">仕入れを登録</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(200px,100%),1fr))", gap: 10 }}>
                <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>仕入れ先 *<input style={inp} list="sup" value={form.supplierName} onChange={(e) => setForm({ ...form, supplierName: e.target.value })} /></label>
                <datalist id="sup">{[...new Set(purchases.map((p) => p.supplierName))].map((n) => <option key={n} value={n} />)}</datalist>
                <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>入荷予定日<input type="date" style={inp} value={form.expectedAt} onChange={(e) => setForm({ ...form, expectedAt: e.target.value })} /></label>
                <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>備考<input style={inp} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
              </div>
              {form.lines.map((l, idx) => (
                <div key={idx} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <select aria-label="品目" style={{ ...inp, flex: 2, minWidth: 180 }} value={l.itemId} onChange={(e) => setForm({ ...form, lines: form.lines.map((x, j) => (j === idx ? { ...x, itemId: e.target.value } : x)) })}>
                    <option value="">品目を選ぶ</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}（在庫{i.stock}）</option>)}
                  </select>
                  <input aria-label="数量" type="number" min={1} placeholder="数量" style={{ ...inp, width: 90 }} value={l.qty} onChange={(e) => setForm({ ...form, lines: form.lines.map((x, j) => (j === idx ? { ...x, qty: e.target.value } : x)) })} />
                  <input aria-label="仕入れ単価" type="number" min={0} placeholder="単価（円）" style={{ ...inp, width: 110 }} value={l.unitCost} onChange={(e) => setForm({ ...form, lines: form.lines.map((x, j) => (j === idx ? { ...x, unitCost: e.target.value } : x)) })} />
                  <button className="adm-btn ico dng" aria-label="この行を削除" title="削除" onClick={() => setForm({ ...form, lines: form.lines.filter((_, j) => j !== idx) })}><IconSvg kind="del" /></button>
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="adm-btn sm" onClick={() => setForm({ ...form, lines: [...form.lines, { itemId: "", qty: "", unitCost: "" }] })}>＋ 行を追加</button>
                <span style={{ flex: 1 }} />
                <button className="adm-btn" onClick={() => setForm(null)}>キャンセル</button>
                <button className="adm-btn pri" onClick={async () => (await act({ action: "createPurchase", ...form }, "仕入れを登録しました")) && setForm(null)}>登録する</button>
              </div>
            </section>
          )}
          <div style={{ overflowX: "auto", marginTop: 14 }}>
            <table className="adm-table">
              <thead><tr>{["番号", "仕入れ先", "内容", "入荷予定", "状態", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
              <tbody>
                {purchases.map((p) => {
                  const st = PST[p.status] ?? PST.ORDERED;
                  return (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 700 }}>P-{String(p.id).padStart(4, "0")}</td>
                      <td>{p.supplierName}</td>
                      <td>{p.lines.map((l) => `${l.name}×${l.qty}`).join("、")}</td>
                      <td>{p.status === "RECEIVED" ? `入荷 ${p.receivedAt}` : p.status === "ORDERED" ? <input type="date" aria-label={`P-${p.id} の入荷予定日`} defaultValue={p.expectedAt} style={{ ...inp, height: 32 }} onBlur={(e) => e.target.value !== p.expectedAt && act({ action: "setExpected", id: p.id, expectedAt: e.target.value }, "入荷予定日を更新しました")} /> : p.expectedAt || "-"}</td>
                      <td><span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span></td>
                      <td>{p.status === "ORDERED" && <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button className="adm-btn sm pri" onClick={() => window.confirm("入荷として在庫に加えます。よろしいですか？") && act({ action: "receivePurchase", id: p.id }, "入荷処理をして、在庫に加えました")}>入荷処理</button>
                        <button className="adm-btn sm" onClick={() => window.confirm("この仕入れをキャンセルしますか？") && act({ action: "cancelPurchase", id: p.id }, "キャンセルしました")}>キャンセル</button>
                      </div>}</td>
                    </tr>
                  );
                })}
                {state === "ok" && purchases.length === 0 && <tr><td colSpan={6} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>仕入れはまだありません</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "history" && (() => {
        const rows = purchases.flatMap((p) => p.lines.map((l) => ({ p, l }))).filter(({ p, l }) =>
          (!hf.item || l.name === hf.item) && (!hf.supplier || p.supplierName === hf.supplier) && (!hf.status || p.status === hf.status) && (!hf.from || p.createdAt >= hf.from) && (!hf.to || p.createdAt <= hf.to));
        const sum = rows.filter(({ p }) => p.status !== "CANCELED").reduce((s, { l }) => s + (l.unitCost ?? 0) * l.qty, 0);
        const reason: Record<string, string> = { PURCHASE: "入荷", ORDER: "注文の引当", ADJUST: "手動の調整" };
        return (
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
              <div className="adm-seg" role="group" aria-label="履歴の種類"><button className={hv === "orders" ? "on" : ""} onClick={() => setHv("orders")}>発注の履歴</button><button className={hv === "moves" ? "on" : ""} onClick={() => setHv("moves")}>在庫の増減</button></div>
              {hv === "orders" && <>
                <select aria-label="品目で絞り込み" style={inp} value={hf.item} onChange={(e) => setHf({ ...hf, item: e.target.value })}><option value="">品目: すべて</option>{[...new Set(purchases.flatMap((p) => p.lines.map((l) => l.name)))].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                <select aria-label="仕入れ先で絞り込み" style={inp} value={hf.supplier} onChange={(e) => setHf({ ...hf, supplier: e.target.value })}><option value="">仕入れ先: すべて</option>{[...new Set(purchases.map((p) => p.supplierName))].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                <select aria-label="状態で絞り込み" style={inp} value={hf.status} onChange={(e) => setHf({ ...hf, status: e.target.value })}><option value="">状態: すべて</option>{Object.entries(PST).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                <input type="date" aria-label="発注日（から）" style={inp} value={hf.from} onChange={(e) => setHf({ ...hf, from: e.target.value })} />〜<input type="date" aria-label="発注日（まで）" style={inp} value={hf.to} onChange={(e) => setHf({ ...hf, to: e.target.value })} />
              </>}
            </div>
            {hv === "orders" ? (
              <>
                <div style={{ overflowX: "auto" }}>
                  <table className="adm-table">
                    <thead><tr>{["発注日", "番号", "仕入れ先", "品目", "数量", "単価", "金額", "入荷予定日", "入荷日", "状態"].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                    <tbody>
                      {rows.map(({ p, l }, i) => {
                        const st = PST[p.status] ?? PST.ORDERED;
                        return (
                          <tr key={`${p.id}-${i}`}>
                            <td style={{ whiteSpace: "nowrap" }}>{p.createdAt.replace(/-/g, "/")}</td>
                            <td style={{ fontWeight: 700 }}>P-{String(p.id).padStart(4, "0")}</td>
                            <td>{p.supplierName}</td><td>{l.name}</td><td>{l.qty}本</td>
                            <td>{l.unitCost === null ? "-" : `¥${l.unitCost.toLocaleString("ja-JP")}`}</td>
                            <td>{l.unitCost === null ? "-" : `¥${(l.unitCost * l.qty).toLocaleString("ja-JP")}`}</td>
                            <td style={{ whiteSpace: "nowrap" }}>{p.expectedAt ? p.expectedAt.replace(/-/g, "/") : "-"}</td>
                            <td style={{ whiteSpace: "nowrap" }}>{p.receivedAt ? p.receivedAt.replace(/-/g, "/") : "-"}</td>
                            <td><span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span></td>
                          </tr>
                        );
                      })}
                      {state === "ok" && rows.length === 0 && <tr><td colSpan={10} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>該当する発注履歴がありません</td></tr>}
                    </tbody>
                  </table>
                </div>
                <p style={{ fontSize: 13, color: "#4d595e", textAlign: "right" }}>{rows.length}件 ／ 仕入れ金額の合計（キャンセルを除く）: <b>¥{sum.toLocaleString("ja-JP")}</b></p>
              </>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="adm-table">
                  <thead><tr>{["日時", "品目", "増減", "理由", "メモ"].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                  <tbody>
                    {moves.map((m) => (
                      <tr key={m.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{m.at.replace(/-/g, "/")}</td><td>{m.name}</td>
                        <td style={{ fontWeight: 700, color: m.delta > 0 ? "#126a3a" : "#c62d33" }}>{m.delta > 0 ? `+${m.delta}` : m.delta}本</td>
                        <td>{reason[m.reason] ?? m.reason}{m.purchaseId ? `（P-${String(m.purchaseId).padStart(4, "0")}）` : m.orderId ? `（A-${String(m.orderId).padStart(4, "0")}）` : ""}</td>
                        <td>{m.note || "-"}</td>
                      </tr>
                    ))}
                    {state === "ok" && moves.length === 0 && <tr><td colSpan={5} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>在庫の増減はまだありません</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {tab === "order" && (
        <div style={{ overflowX: "auto", marginTop: 14 }}>
          <table className="adm-table">
            <thead><tr>{["注文番号", "注文者", "ボトル", "本数", "在庫", "状態", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>
              {orders.map((o) => {
                const need = new Map<string, number>();
                for (const x of o.items) need.set(x.bottleType, (need.get(x.bottleType) ?? 0) + x.qty);
                const missing = [...need.keys()].some((n) => !items.some((i) => i.name === n));
                const short = [...need].filter(([n, q]) => (items.find((i) => i.name === n)?.stock ?? 0) < q);
                const held = o.allocated > 0;
                return (
                  <tr key={o.id}>
                    <td style={{ fontWeight: 700 }}>{o.no}</td>
                    <td>{o.orderer || "-"}</td>
                    <td>{o.items.length ? o.items.map((x, k) => <div key={k}>{x.bottleType || "（種類なし）"}×{x.qty}</div>) : "-"}</td>
                    <td>{o.qty}</td>
                    <td>{[...need.keys()].map((n) => { const it = items.find((i) => i.name === n); return <div key={n}>{it ? `${it.stock}本` : <span style={{ color: "#c62d33" }}>品目なし</span>}</div>; })}</td>
                    <td><span className="adm-chip" style={held ? { color: "#126a3a", background: "#dff6e8" } : missing || short.length ? { color: "#c62d33", background: "#fdeceb" } : { color: "#4d595e", background: "#eaf0f3" }}>{held ? "引当済み" : missing ? "品目なし" : short.length ? "在庫不足" : "未引当"}</span></td>
                    <td><div style={{ display: "flex", justifyContent: "flex-end" }}>
                      {held ? <button className="adm-btn sm" onClick={() => act({ action: "release", orderId: o.id }, "引当を解除して在庫に戻しました")}>引当を解除</button>
                        : <button className="adm-btn sm pri" disabled={missing || need.size === 0} onClick={() => act({ action: "allocate", orderId: o.id }, "在庫から引き当てました")}>在庫を引き当てる</button>}
                    </div></td>
                  </tr>
                );
              })}
              {state === "ok" && orders.length === 0 && <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>対象の注文がありません（キャンセル・納品完了を除く）</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
