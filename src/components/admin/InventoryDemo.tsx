import { useMemo, useState } from "react";
import AdminLayout, { DemoBanner } from "./AdminLayout";
import { ORDER_OPTIONS } from "../../lib/adminOrders";

type Item = { name: string; stock: number; point: number; incoming: number; arrival: string };
// デモ用のサンプル在庫（実データではありません）
const seed = (): Item[] => ORDER_OPTIONS.bottleType.map((name, i) => ({ name, stock: [48, 6, 120, 0, 24, 9, 80, 3, 36, 15][i % 10] + i, point: 20, incoming: i % 4 === 1 ? 60 : 0, arrival: i % 4 === 1 ? new Date(Date.now() + (3 + i) * 86400000).toISOString().slice(0, 10).replace(/-/g, "/") : "" }));

/** 在庫管理（デモ）: 在庫の自動引き当てと不足アラート・自動発注の未実装機能のイメージ */
export default function InventoryDemo() {
  const [items, setItems] = useState<Item[]>(seed);
  const [only, setOnly] = useState(false);
  const [msg, setMsg] = useState("");
  const state = (i: Item) => (i.stock === 0 ? { label: "欠品", fg: "#c62d33", bg: "#fdeceb" } : i.stock < i.point ? { label: "残りわずか", fg: "#8a5a00", bg: "#fff4d6" } : { label: "十分", fg: "#126a3a", bg: "#dff6e8" });
  const low = items.filter((i) => i.stock < i.point);
  const total = items.reduce((s, i) => s + i.stock, 0);
  const rows = useMemo(() => (only ? low : items), [only, low, items]);
  const max = Math.max(1, ...items.map((i) => i.stock));
  const adjust = (name: string, d: number) => setItems((p) => p.map((i) => (i.name === name ? { ...i, stock: Math.max(0, i.stock + d) } : i)));

  return (
    <AdminLayout title="在庫管理" crumb="在庫管理" actions={<span className="adm-chip" style={{ background: "#fff1e3", color: "#c76a00" }}>デモ</span>}>
      <DemoBanner feature="在庫管理" points={["注文が入ると、ボトルの在庫を自動で引き当て・減算", "発注点を下回ったら、アラートと自動の発注メールをお知らせ", "入荷予定と在庫を見比べて、納期の目安をお客様へ自動で案内"]} />
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#eaf3fd", color: "#1c4984" }}>{msg}</div>}
      <div className="adm-stats" style={{ marginBottom: 24 }}>
        {[["在庫の合計", `${total}本`], ["発注点を下回る商品", `${low.length}種`], ["欠品", `${items.filter((i) => i.stock === 0).length}種`], ["入荷予定", `${items.reduce((s, i) => s + i.incoming, 0)}本`]].map(([l, v]) => (
          <div key={l} className="adm-stat"><div style={{ fontSize: 14, fontWeight: 700 }}>{l}</div><div style={{ fontSize: 30, fontWeight: 800, marginTop: 10 }}>{v}</div></div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <button className={`adm-btn sm${only ? " pri" : ""}`} onClick={() => setOnly((x) => !x)}>不足のみ表示</button>
        <button className="adm-btn sm" onClick={() => setMsg(`デモのため、発注メールは送られません。導入すると、不足している${low.length}種を、仕入先へ自動で発注できます`)}>不足分をまとめて発注</button>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead><tr>{["ボトル種類", "在庫数", "状態", "発注点", "入荷予定", "入荷予定日", "在庫の目安", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((i) => {
              const st = state(i);
              return (
                <tr key={i.name}>
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{i.name}</td>
                  <td>{i.stock}本</td>
                  <td><span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span></td>
                  <td>{i.point}本</td>
                  <td>{i.incoming ? `${i.incoming}本` : "-"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{i.arrival ? `${i.arrival}（${i.incoming}本）` : "-"}</td>
                  <td style={{ minWidth: 140 }}><div style={{ height: 8, borderRadius: 6, background: "#eef3f6" }}><div style={{ width: `${(i.stock / max) * 100}%`, height: "100%", borderRadius: 6, background: st.fg, opacity: 0.7 }} /></div></td>
                  <td><div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}><button className="adm-btn sm" onClick={() => adjust(i.name, -1)} aria-label={`${i.name}の在庫を1減らす`}>−</button><button className="adm-btn sm" onClick={() => adjust(i.name, 1)} aria-label={`${i.name}の在庫を1増やす`}>＋</button></div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={{ marginTop: 16, fontSize: 12, color: "#9caeb8" }}>※ 表の数値はデモ用のサンプルです。実際の在庫とは関係なく、保存もされません。</p>
    </AdminLayout>
  );
}
