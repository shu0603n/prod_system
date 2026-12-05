import { useState } from "react";
import { FEATURES, MODE_LABEL, type FeatureKey, type FeatureMode } from "../../lib/features";
import { reloadFeatures, useFeatures } from "../../lib/useFeatures";

/** 機能ごとに「有効 / デモ表示 / 表示しない」を選ぶ */
export default function FeatureSettings() {
  const { features } = useFeatures();
  const [msg, setMsg] = useState("");
  const change = async (key: FeatureKey, mode: FeatureMode) => {
    const r = await fetch("/api/admin/features", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, mode }) });
    setMsg(r.ok ? "保存しました" : "保存できませんでした");
    await reloadFeatures();
  };
  return (
    <div>
      <h2 className="adm-h2">機能の表示設定</h2>
      <p style={{ fontSize: 13, color: "#77878f", margin: "6px 0 16px" }}>管理画面のメニューに出す機能を選びます。「デモ表示」は、保存や送信をしない見本の画面です。「表示しない」はメニューからも消えます。</p>
      <div style={{ display: "grid", gap: 12 }}>
        {FEATURES.map((f) => (
          <div key={f.key} className="adm-card" style={{ padding: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <b>{f.label}</b>
            <div role="radiogroup" aria-label={f.label} style={{ display: "flex", gap: 6 }}>
              {f.modes.map((m) => (
                <button key={m} role="radio" aria-checked={features[f.key] === m} className={`adm-btn sm${features[f.key] === m ? " pri" : ""}`} onClick={() => change(f.key, m)}>{MODE_LABEL[m]}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {msg && <p role="status" style={{ fontSize: 13, color: "#126a3a" }}>{msg}</p>}
    </div>
  );
}
