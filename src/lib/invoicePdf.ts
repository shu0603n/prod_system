/** 請求書をキャンバスに描き（A4・150dpi）、1ページのPDFにする。ブラウザの日本語フォントを使うため追加ライブラリは不要 */
export type InvoiceLine = { name: string; qty: number; unit: number };
export type InvoiceData = {
  no: string;
  issuedAt: string; // yyyy-mm-dd
  dueAt: string;
  billTo: string; // 請求先（会社名・店名）
  person: string; // 担当者名
  address: string;
  lines: InvoiceLine[];
  issuer: string; // 発行元
  issuerInfo: string; // 発行元の住所・TEL
  bank: string; // 振込先
  note: string;
};

export const TAX_RATE = 0.1;
export const A4 = { w: 1240, h: 1754 };
export const calc = (lines: InvoiceLine[]) => {
  const sub = lines.reduce((s, l) => s + Math.round(l.qty * l.unit), 0);
  const tax = Math.floor(sub * TAX_RATE);
  return { sub, tax, total: sub + tax };
};
const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const day = (d: string) => (d ? d.replace(/-/g, "/") : "-");
const FONT = '"Noto Sans JP","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo",sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let cur = "";
    for (const ch of para) {
      if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch;
    }
    out.push(cur);
  }
  return out;
}

export function drawInvoice(canvas: HTMLCanvasElement, d: InvoiceData): void {
  canvas.width = A4.w;
  canvas.height = A4.h;
  const c = canvas.getContext("2d");
  if (!c) return;
  const { sub, tax, total } = calc(d.lines);
  const L = 90, R = A4.w - 90;
  c.fillStyle = "#fff"; c.fillRect(0, 0, A4.w, A4.h);
  c.fillStyle = "#1b2124"; c.textBaseline = "alphabetic";

  c.font = `700 56px ${FONT}`; c.textAlign = "center"; c.fillText("請 求 書", A4.w / 2, 150);
  c.textAlign = "right"; c.font = `400 24px ${FONT}`;
  c.fillText(`請求書番号  ${d.no}`, R, 210); c.fillText(`請求日  ${day(d.issuedAt)}`, R, 245);

  // 請求先
  c.textAlign = "left"; c.font = `700 40px ${FONT}`;
  const name = `${d.billTo || "（請求先）"} 御中`;
  c.fillText(name, L, 300);
  c.fillRect(L, 316, 640, 3);
  c.font = `400 24px ${FONT}`;
  let y = 358;
  if (d.person) { c.fillText(`${d.person} 様`, L, y); y += 34; }
  if (d.address) { c.fillStyle = "#4d595e"; for (const t of wrap(c, d.address, 640)) { c.fillText(t, L, y); y += 32; } c.fillStyle = "#1b2124"; }

  // 発行元
  c.textAlign = "left"; let iy = 300; const ix = 760;
  if (d.issuer) { c.font = `700 30px ${FONT}`; c.fillText(d.issuer, ix, iy); iy += 38; }
  c.font = `400 22px ${FONT}`; c.fillStyle = "#4d595e";
  if (d.issuerInfo) for (const t of wrap(c, d.issuerInfo, R - ix)) { c.fillText(t, ix, iy); iy += 30; }
  c.fillStyle = "#1b2124";

  // ご請求金額
  const by = 520;
  c.fillStyle = "#f2f6f8"; c.fillRect(L, by, R - L, 110);
  c.fillStyle = "#1b2124"; c.font = `700 28px ${FONT}`; c.textAlign = "left"; c.fillText("ご請求金額（税込）", L + 28, by + 66);
  c.font = `800 58px ${FONT}`; c.textAlign = "right"; c.fillText(yen(total), R - 28, by + 80);
  c.font = `400 24px ${FONT}`; c.textAlign = "left"; c.fillText(`お支払期限  ${day(d.dueAt)}`, L, by + 160);

  // 明細
  let ty = by + 210;
  const cols = { name: L + 16, qty: 760, unit: 930, amt: R - 16 };
  c.fillStyle = "#1b2124"; c.fillRect(L, ty, R - L, 52);
  c.fillStyle = "#fff"; c.font = `700 24px ${FONT}`;
  c.textAlign = "left"; c.fillText("品目", cols.name, ty + 35);
  c.textAlign = "right"; c.fillText("数量", cols.qty, ty + 35); c.fillText("単価", cols.unit, ty + 35); c.fillText("金額", cols.amt, ty + 35);
  ty += 52; c.fillStyle = "#1b2124"; c.font = `400 26px ${FONT}`;
  for (const l of d.lines.slice(0, 12)) {
    c.textAlign = "left"; c.fillText(l.name.length > 24 ? `${l.name.slice(0, 23)}…` : l.name, cols.name, ty + 38);
    c.textAlign = "right"; c.fillText(String(l.qty), cols.qty, ty + 38); c.fillText(yen(l.unit), cols.unit, ty + 38); c.fillText(yen(Math.round(l.qty * l.unit)), cols.amt, ty + 38);
    ty += 58; c.fillStyle = "#dbe6eb"; c.fillRect(L, ty - 1, R - L, 2); c.fillStyle = "#1b2124";
  }
  // 合計
  ty += 36; c.font = `400 26px ${FONT}`;
  const row = (label: string, v: string, bold = false) => {
    c.font = `${bold ? 700 : 400} ${bold ? 30 : 26}px ${FONT}`;
    c.textAlign = "left"; c.fillText(label, 760, ty); c.textAlign = "right"; c.fillText(v, R - 16, ty); ty += bold ? 0 : 44;
  };
  row("小計", yen(sub)); row(`消費税（${Math.round(TAX_RATE * 100)}%）`, yen(tax));
  c.fillRect(760, ty - 24, R - 760, 2); ty += 18; row("合計", yen(total), true);

  // 振込先・備考
  ty += 80; c.textAlign = "left";
  if (d.bank) { c.font = `700 24px ${FONT}`; c.fillText("お振込先", L, ty); ty += 36; c.font = `400 24px ${FONT}`; for (const t of wrap(c, d.bank, R - L)) { c.fillText(t, L, ty); ty += 34; } ty += 20; }
  if (d.note) { c.font = `700 24px ${FONT}`; c.fillText("備考", L, ty); ty += 36; c.font = `400 24px ${FONT}`; for (const t of wrap(c, d.note, R - L)) { c.fillText(t, L, ty); ty += 34; } }
}

/** キャンバス → 1ページのPDF（JPEG画像を貼ったA4）。バイト列を返す */
export async function canvasToPdf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.92));
  if (!blob) throw new Error("画像を作れませんでした");
  const jpg = new Uint8Array(await blob.arrayBuffer());
  const W = 595.28, H = 841.89;
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (u: Uint8Array) => { parts.push(u); len += u.length; };
  const text = (s: string) => push(enc.encode(s));
  const obj = (n: number, body: () => void) => { offsets[n] = len; text(`${n} 0 obj\n`); body(); text("\nendobj\n"); };
  text("%PDF-1.4\n%âãÏÓ\n");
  obj(1, () => text("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => text("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  obj(3, () => text(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => { text(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); text("\nendstream"); });
  const content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
  obj(5, () => text(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  const xref = len;
  text(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i++) text(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  text(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let p = 0;
  for (const u of parts) { out.set(u, p); p += u.length; }
  return out;
}

export function toBase64(u: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
