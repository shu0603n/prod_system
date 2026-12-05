/** デザイン画像。guide=true のとき、AIオリシャンメーカーと同じガイド（印刷範囲・サイズ表記）を上から重ねる */
export function DesignImage({ src, alt, guide }: { src: string | undefined; alt: string; guide: boolean }) {
  return (
    <div style={{ position: "relative", borderRadius: 8, border: "1px solid #dbe6eb", overflow: "hidden", background: "repeating-conic-gradient(#eef3f6 0 25%,#fff 0 50%) 0 0/16px 16px" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} style={{ width: "100%", display: "block" }} />
      {guide && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/design/guide-outline.png?v=3" alt="" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
      )}
    </div>
  );
}

/** ガイドの表示 / 非表示（初期値はオフ） */
export function GuideSwitch({ on, setOn }: { on: boolean; setOn: (v: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label="ガイドを重ねて確認" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
      <span style={{ color: "#4d595e", fontWeight: 700 }}>ガイド</span>
      <div style={{ display: "flex", background: "#eaf0f3", borderRadius: 999, padding: 2 }}>
        {([[false, "非表示"], [true, "表示"]] as const).map(([v, l]) => (
          <button key={l} role="radio" aria-checked={on === v} onClick={() => setOn(v)} style={{ minWidth: 64, minHeight: 32, border: 0, borderRadius: 999, fontWeight: 800, fontSize: 12, cursor: "pointer", background: on === v ? "#3385f0" : "transparent", color: on === v ? "#fff" : "#4d595e", fontFamily: "inherit" }}>{l}</button>
        ))}
      </div>
    </div>
  );
}
