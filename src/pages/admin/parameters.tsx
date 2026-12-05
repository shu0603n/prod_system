import { useCallback, useEffect, useState } from "react";
import FeatureSettings from "../../components/admin/FeatureSettings";
import { useMe } from "../../lib/useMe";
import AdminLayout, { IconSvg, Portal } from "../../components/admin/AdminLayout";
import { PARAM_CATEGORIES } from "../../lib/parameterDefaults";

type Variety = { name: string; description: string };
type PriceRange = { minQuantity: number; maxQuantity: number | null; price: number };
type Product = { id?: number; name: string; image: string; led: string; alcohol: string; volume: string; origin: string; taste: string; description: string; sortId: number; varieties: Variety[]; priceRanges: PriceRange[] };

const emptyProduct = (): Product => ({ name: "", image: "", led: "", alcohol: "", volume: "内容量：750ml", origin: "", taste: "", description: "", sortId: 0, varieties: [], priceRanges: [] });
const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

async function api<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, data: (await r.json().catch(() => ({}))) as T & { error?: string } };
}

export default function ParametersPage() {
  const [params, setParams] = useState<Record<string, string[]>>({});
  const [products, setProducts] = useState<Product[]>([]);
  const [sel, setSel] = useState<string>(PARAM_CATEGORIES[0].key);
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<{ idx: number | null; value: string } | null>(null);
  const [pdlg, setPdlg] = useState<Product | null>(null);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api<{ params: Record<string, string[]> }>("GET", "/api/admin/parameters"), api<{ products: Product[] }>("GET", "/api/admin/bottle-products")]);
    if (a.ok) setParams(a.data.params);
    else setMsg(a.data.error ?? "読み込みに失敗しました");
    if (b.ok) setProducts(b.data.products);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const label = PARAM_CATEGORIES.find((c) => c.key === sel)?.label ?? "";
  const values = params[sel] ?? [];
  const save = async (next: string[]) => {
    const r = await api("PUT", "/api/admin/parameters", { category: sel, values: next });
    setMsg(r.ok ? "" : r.data.error ?? "保存に失敗しました");
    await load();
  };
  const submitEdit = async () => {
    if (!edit || !edit.value.trim()) return;
    const next = [...values];
    if (edit.idx === null) next.push(edit.value.trim());
    else next[edit.idx] = edit.value.trim();
    setEdit(null);
    await save(next);
  };
  const reset = async () => {
    if (!window.confirm(`「${label}」を初期値に戻しますか？`)) return;
    const r = await api("DELETE", `/api/admin/parameters?category=${sel}`);
    setMsg(r.ok ? "" : r.data.error ?? "失敗しました");
    await load();
  };

  const saveProduct = async () => {
    if (!pdlg) return;
    const r = await api(pdlg.id ? "PUT" : "POST", "/api/admin/bottle-products", pdlg);
    if (!r.ok) {
      setMsg(r.data.error ?? "保存に失敗しました");
      return;
    }
    setMsg("");
    setPdlg(null);
    await load();
  };
  const delProduct = async (p: Product) => {
    if (!window.confirm(`「${p.name}」を削除しますか？`)) return;
    const r = await api("DELETE", `/api/admin/bottle-products?id=${p.id}`);
    setMsg(r.ok ? "" : r.data.error ?? "削除に失敗しました");
    await load();
  };
  const setP = (patch: Partial<Product>) => setPdlg((p) => (p ? { ...p, ...patch } : p));

  const { me: role, loaded: roleLoaded } = useMe();
  if (roleLoaded && !role.admin) return <AdminLayout title="パラメータ管理" crumb="パラメータ管理"><p>パラメータの設定は、管理者権限のあるアカウントだけが行えます。権限が必要な場合は、admin アカウントに依頼してください。</p></AdminLayout>;
  return (
    <AdminLayout title="パラメータ管理" crumb="パラメータ管理">
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#fdeceb", color: "#c62d33" }}>{msg}</div>}
      <div className="adm-card" style={{ display: "flex", minHeight: 520, overflow: "hidden" }}>
        <nav aria-label="カテゴリ" style={{ width: 180, borderRight: "1px solid #dbe6eb", flexShrink: 0 }}>
          {PARAM_CATEGORIES.map((c) => (
            <button key={c.key} onClick={() => setSel(c.key)} style={{ display: "block", width: "100%", textAlign: "left", padding: "12px 16px", border: 0, borderLeft: `3px solid ${sel === c.key ? "#3385f0" : "transparent"}`, background: sel === c.key ? "#eaf3fd" : "none", font: "inherit", fontWeight: sel === c.key ? 700 : 400, cursor: "pointer" }}>{c.label}</button>
          ))}
          <button onClick={() => setSel("__features")} style={{ display: "block", width: "100%", textAlign: "left", padding: "12px 16px", border: 0, borderTop: "1px solid #dbe6eb", borderLeft: `3px solid ${sel === "__features" ? "#3385f0" : "transparent"}`, background: sel === "__features" ? "#eaf3fd" : "none", color: sel === "__features" ? "#1c4984" : "#4d595e", fontWeight: 700, cursor: "pointer", font: "inherit" }}>機能の表示設定</button>
        </nav>

        <div style={{ flex: 1, minWidth: 0, padding: 20 }}>
          {sel === "__features" ? (
            <FeatureSettings />
          ) : sel === "bottle_type" ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}><h2 className="adm-h2">{label}（商品）</h2><span style={{ fontSize: 13, color: "#77878f" }}>{products.length} 件</span></div>
                <button className="adm-btn pri" onClick={() => setPdlg(emptyProduct())}>＋ 商品を追加</button>
              </div>
              <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
                {products.map((p) => (
                  <article key={p.id} className="adm-card" style={{ padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <div>
                        <b style={{ fontSize: 16 }}>{p.name}</b>{p.taste && <span className="adm-chip" style={{ background: "#eaf3fd", color: "#1c4984", marginLeft: 8 }}>{p.taste}</span>}
                        <div style={{ fontSize: 12, color: "#77878f", marginTop: 4 }}>{[p.led, p.alcohol, p.volume, p.origin].filter(Boolean).join(" ／ ")}</div>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="adm-btn ico" aria-label="編集" title="編集" onClick={() => setPdlg(structuredClone(p))}><IconSvg kind="edit" /></button>
                        <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => delProduct(p)}><IconSvg kind="del" /></button>
                      </div>
                    </div>
                    {p.varieties.length > 0 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>{p.varieties.map((v) => <span key={v.name} className="adm-chip" style={{ background: "#f1f5f7", color: "#4d595e" }} title={v.description}>{v.name}</span>)}</div>}
                    {p.priceRanges.length > 0 && (
                      <div style={{ fontSize: 12, color: "#4d595e", marginTop: 10, display: "flex", gap: 14, flexWrap: "wrap" }}>
                        {p.priceRanges.map((r, i) => <span key={i}>{r.minQuantity}〜{r.maxQuantity ?? ""}本 <b>{yen(r.price)}</b></span>)}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}><h2 className="adm-h2">{label}</h2><span style={{ fontSize: 13, color: "#77878f" }}>{values.length} 件</span></div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="adm-btn" onClick={reset}>初期値に戻す</button>
                  <button className="adm-btn pri" onClick={() => setEdit({ idx: null, value: "" })}>＋ 追加</button>
                </div>
              </div>
              <div style={{ display: "grid", gap: 6, marginTop: 16 }}>
                {values.length === 0 && <div style={{ padding: 40, textAlign: "center", color: "#77878f" }}>値がありません。「追加」から追加してください。</div>}
                {values.map((v, i) => (
                  <div key={`${v}-${i}`} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 14px", border: "1px solid #dbe6eb", borderRadius: 8 }}>
                    <span style={{ minWidth: 32, color: "#77878f", fontSize: 13 }}>{i + 1}.</span>
                    <span style={{ flex: 1 }}>{v}</span>
                    <button className="adm-btn ico" aria-label="編集" title="編集" onClick={() => setEdit({ idx: i, value: v })}><IconSvg kind="edit" /></button>
                    <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => window.confirm(`「${v}」を削除しますか？`) && save(values.filter((_, j) => j !== i))}><IconSvg kind="del" /></button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {edit && (
        <Portal>
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.5)", display: "grid", placeItems: "center", padding: 16, zIndex: 100 }} onClick={() => setEdit(null)}>
          <form className="adm-card" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void submitEdit(); }} style={{ width: "100%", maxWidth: 400, padding: 20 }}>
            <h2 className="adm-h2">{label}を{edit.idx === null ? "追加" : "編集"}</h2>
            <input className="adm-in" autoFocus value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} style={{ margin: "14px 0" }} aria-label="値" />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" className="adm-btn" onClick={() => setEdit(null)}>キャンセル</button>
              <button type="submit" className="adm-btn pri">保存</button>
            </div>
          </form>
        </div>
        </Portal>
      )}

      {pdlg && (
        <Portal>
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.5)", display: "grid", placeItems: "center", padding: 16, zIndex: 100 }} onClick={() => setPdlg(null)}>
          <div className="adm-card" role="dialog" aria-modal="true" aria-label="商品の編集" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 720, maxHeight: "92vh", overflowY: "auto", padding: 20 }}>
            <h2 className="adm-h2">{pdlg.id ? "商品を編集" : "商品を追加"}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, marginTop: 14 }}>
              {([["name", "商品名"], ["image", "画像パス（例: /bottles/xxx.png）"], ["led", "LED"], ["alcohol", "度数"], ["volume", "内容量"], ["origin", "原産国"], ["taste", "味（辛口・甘口 など）"]] as const).map(([k, l]) => (
                <label key={k} style={{ fontSize: 12, color: "#4d595e" }}>{l}<input className="adm-in" value={pdlg[k]} onChange={(e) => setP({ [k]: e.target.value } as Partial<Product>)} style={{ marginTop: 4 }} /></label>
              ))}
              <label style={{ fontSize: 12, color: "#4d595e" }}>表示順<input className="adm-in" type="number" value={pdlg.sortId} onChange={(e) => setP({ sortId: Number(e.target.value) })} style={{ marginTop: 4 }} /></label>
            </div>
            <label style={{ display: "block", fontSize: 12, color: "#4d595e", marginTop: 12 }}>説明<textarea className="adm-in" rows={3} value={pdlg.description} onChange={(e) => setP({ description: e.target.value })} style={{ marginTop: 4, height: "auto", padding: 10 }} /></label>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "18px 0 8px" }}><b>種類（フレーバー）</b><button className="adm-btn sm" onClick={() => setP({ varieties: [...pdlg.varieties, { name: "", description: "" }] })}>＋ 追加</button></div>
            {pdlg.varieties.map((v, i) => (
              <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                <input className="adm-in" placeholder="名前" value={v.name} onChange={(e) => setP({ varieties: pdlg.varieties.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} style={{ flex: 1 }} />
                <input className="adm-in" placeholder="説明" value={v.description} onChange={(e) => setP({ varieties: pdlg.varieties.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) })} style={{ flex: 2 }} />
                <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => setP({ varieties: pdlg.varieties.filter((_, j) => j !== i) })}><IconSvg kind="del" /></button>
              </div>
            ))}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "18px 0 8px" }}><b>価格帯</b><button className="adm-btn sm" onClick={() => setP({ priceRanges: [...pdlg.priceRanges, { minQuantity: 0, maxQuantity: null, price: 0 }] })}>＋ 追加</button></div>
            {pdlg.priceRanges.map((r, i) => (
              <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6, alignItems: "center" }}>
                <input className="adm-in" type="number" aria-label="最小本数" placeholder="最小本数" value={r.minQuantity} onChange={(e) => setP({ priceRanges: pdlg.priceRanges.map((x, j) => (j === i ? { ...x, minQuantity: Number(e.target.value) } : x)) })} />
                〜
                <input className="adm-in" type="number" aria-label="最大本数" placeholder="最大（空=上限なし）" value={r.maxQuantity ?? ""} onChange={(e) => setP({ priceRanges: pdlg.priceRanges.map((x, j) => (j === i ? { ...x, maxQuantity: e.target.value === "" ? null : Number(e.target.value) } : x)) })} />
                <input className="adm-in" type="number" aria-label="単価" placeholder="単価（円）" value={r.price} onChange={(e) => setP({ priceRanges: pdlg.priceRanges.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)) })} />
                <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => setP({ priceRanges: pdlg.priceRanges.filter((_, j) => j !== i) })}><IconSvg kind="del" /></button>
              </div>
            ))}

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
              <button className="adm-btn" onClick={() => setPdlg(null)}>キャンセル</button>
              <button className="adm-btn pri" onClick={saveProduct}>保存</button>
            </div>
          </div>
        </div>
        </Portal>
      )}
    </AdminLayout>
  );
}
