import { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import { addDesign } from "../lib/savedDesigns";
import EstimateOrder from "../components/EstimateOrder";

/**
 * AIオリシャンメーカー（2Dデザイン編集 / 3Dボトルプレビュー）
 * - 2D: A4横 297×210mm の元画像の上に、推奨サイズガイドを重ねて表示
 *   黒枠（ボトル正面）= 横130mm × 縦155mm 固定
 * - 3D: /bottle-maker と同じ three.js ボトルに、2Dで作った画像を反映
 */

// ---- サイズ定義（mm）。必ずこのサイズ ----
const PX_PER_MM = 5;
const A4_W = 297;
const A4_H = 210;
const FRONT_W = 130;
const FRONT_H = 155;
const FRONT_X = (A4_W - FRONT_W) / 2; // 83.5
const FRONT_Y = 45; // 黒枠の上端（下端は200mm＝底巻き込み10mmの上）
const NECK_H = 20; // ネックシール箇所
const BOTTOM_H = 10; // ボトル底巻き込み箇所
const SIDE_W = 27; // 貼り合わせ（文字不可）

const GOLD = "#e8c36a";

const TASTES = [
  { id: "neon", name: "ネオン・夜景", c: ["#ff2d95", "#2b1bff", "#0b0420"] },
  { id: "lux", name: "ラグジュアリー", c: ["#f0cf79", "#9a6a1c", "#2a1a06"] },
  { id: "pink", name: "姫系ピンク", c: ["#ffd1e4", "#ff7fb0", "#7a1f4d"] },
  { id: "wa", name: "和風・モダン", c: ["#d9b27a", "#7a2a22", "#1a1410"] },
];


// おまかせ画面で試せるAIモデル（[モデルID, ボタンの表示名]）
const AI_MODELS: { provider: "openai" | "gemini"; label: string; models: [string, string][] }[] = [
  { provider: "openai", label: "ChatGPT", models: [["gpt-image-2.5-flare", "ChatGPT 2.5 flare"], ["gpt-image-1.5", "ChatGPT 1.5"], ["gpt-image-1", "ChatGPT 1"]] },
  { provider: "gemini", label: "Gemini", models: [["gemini-2.5-flash-image", "Gemini 2.5 Flash"], ["gemini-3.1-flash-image", "Gemini 3.1 Flash"], ["gemini-3-pro-image", "Gemini 3 Pro"]] },
];

const CAPS = [
  "gold", "silver", "pink", "white", "black", "red", "purple", "pastelPink",
  "pastelBlue", "yellow", "blue", "orange", "green", "pastelPurple", "bronze",
];
/** 色選択アイコンの色（実際のボトルのテクスチャから取った 暗・中・明 の3色。金属らしい濃淡で表示） */
const CAP_TONE: Record<string, [string, string, string]> = {
  gold: ["#b67c17", "#dfaa28", "#ebd160"], silver: ["#8a8a8a", "#c1cec9", "#e3e3e3"], pink: ["#ab5d5a", "#d2887b", "#e3b5a2"],
  white: ["#b7c4bf", "#ebebeb", "#fefefe"], black: ["#202122", "#47474a", "#677270"], red: ["#822117", "#a93f23", "#c47950"],
  purple: ["#732377", "#973390", "#b163ab"], pastelPink: ["#d5c3c3", "#eec9ca", "#f9d3d4"], pastelBlue: ["#9acfc5", "#b0e4dc", "#bff4f1"],
  yellow: ["#af9827", "#e4d93c", "#e8f574"], blue: ["#005fae", "#006eb8", "#2593bf"], orange: ["#c06037", "#f79653", "#eac293"],
  green: ["#216b21", "#308a3a", "#56b36d"], pastelPurple: ["#a095c1", "#b4a6d0", "#bdbdda"], bronze: ["#a05918", "#d28b24", "#e8c156"],
};
const LABEL_TONE: Record<string, [string, string, string]> = {
  "label-gold": ["#3d2406", "#966e1a", "#d8cc69"], "label-black": ["#040d0e", "#101a1a", "#2c3a35"],
  "label-silver": ["#515151", "#a5a5a5", "#d6e6df"], "label-pink": ["#924774", "#c96a9a", "#dea6c1"],
};
const toneBg = ([lo, mid, hi]: [string, string, string]) => `linear-gradient(135deg, ${hi} 0%, ${mid} 45%, ${lo} 100%)`;
const LABELS = [
  { value: "label-gold", src: "label-gold" },
  { value: "label-black", src: "label-black" },
  { value: "label-silver", src: "label-white" },
  { value: "label-pink", src: "label-pink" },
];

type Tab = "2d" | "3d";
type Panel = "upload" | "ai" | "text" | "auto";

interface TextItem {
  text: string;
  size: number; // mm
  font: string;
  color: string;
  weight: number;
  curve: number; // 湾曲 -360〜360°（弧の角度。+: 上に凸 / -: 下に凸 / 0: まっすぐ）
  angle: number; // 角度 -180〜180°（文字全体の回転）
  x: number; // mm（A4上）
  y: number; // mm（ベースライン）
  opacity: number; // 0-100
  grad: boolean;
  color2: string;
  gradAngle: number; // 0=左→右 90=上→下
  strokeW: number; // mm（縁取り）
  strokeColor: string;
  shadowBlur: number; // mm
  shadowDist: number; // mm
  shadowColor: string;
  spacing: number; // mm（字間）
  visible: boolean;
}
const DETAIL_DEFAULT = { opacity: 100, grad: false, color2: "#ffffff", gradAngle: 90, strokeW: 0, strokeColor: "#000000", shadowBlur: 0, shadowDist: 0, shadowColor: "#000000", spacing: 0 };

const FONTS = [
  { name: "Noto Serif JP", label: "明朝（Noto Serif）", spec: "wght@400;700;900", group: "日本語" },
  { name: "Noto Sans JP", label: "ゴシック（Noto Sans）", spec: "wght@400;700;900", group: "日本語" },
  { name: "Shippori Mincho", label: "しっぽり明朝", spec: "wght@400;500;600;700;800", group: "日本語" },
  { name: "Zen Old Mincho", label: "Zen オールド明朝", spec: "wght@400;700;900", group: "日本語" },
  { name: "Zen Antique", label: "Zen アンティーク", spec: "", group: "日本語" },
  { name: "Kaisei Decol", label: "解星デコール", spec: "wght@400;700", group: "日本語" },
  { name: "Kaisei Tokumin", label: "解星特ミン", spec: "wght@400;700;800", group: "日本語" },
  { name: "Sawarabi Mincho", label: "さわらび明朝", spec: "", group: "日本語" },
  { name: "Hina Mincho", label: "ひな明朝", spec: "", group: "日本語" },
  { name: "Yuji Syuku", label: "筆風・粛", spec: "", group: "日本語" },
  { name: "Yuji Boku", label: "筆風・墨", spec: "", group: "日本語" },
  { name: "Zen Maru Gothic", label: "丸ゴシック", spec: "wght@400;700;900", group: "日本語" },
  { name: "Zen Kaku Gothic New", label: "Zen 角ゴシック", spec: "wght@400;700;900", group: "日本語" },
  { name: "M PLUS Rounded 1c", label: "M+ 丸ゴシック", spec: "wght@400;700;900", group: "日本語" },
  { name: "M PLUS 1p", label: "M+ 1p", spec: "wght@400;700;900", group: "日本語" },
  { name: "Kosugi Maru", label: "小杉丸ゴシック", spec: "", group: "日本語" },
  { name: "Sawarabi Gothic", label: "さわらびゴシック", spec: "", group: "日本語" },
  { name: "Dela Gothic One", label: "極太ゴシック", spec: "", group: "日本語" },
  { name: "RocknRoll One", label: "ロックンロール", spec: "", group: "日本語" },
  { name: "Reggae One", label: "レゲエ", spec: "", group: "日本語" },
  { name: "Rampart One", label: "ランパート（立体）", spec: "", group: "日本語" },
  { name: "Stick", label: "スティック", spec: "", group: "日本語" },
  { name: "Train One", label: "トレイン", spec: "", group: "日本語" },
  { name: "DotGothic16", label: "ドットゴシック", spec: "", group: "日本語" },
  { name: "Potta One", label: "ポッタ（ぽってり）", spec: "", group: "日本語" },
  { name: "Mochiy Pop One", label: "モチィポップ", spec: "", group: "日本語" },
  { name: "Yusei Magic", label: "油性マジック", spec: "", group: "日本語" },
  { name: "Klee One", label: "クレー（手書き教科書）", spec: "wght@400;600", group: "日本語" },
  { name: "Yomogi", label: "よもぎ（手書き）", spec: "", group: "日本語" },
  { name: "Kiwi Maru", label: "キウイ丸", spec: "", group: "日本語" },
  { name: "Zen Kurenaido", label: "Zen 紅道", spec: "", group: "日本語" },
  { name: "Hachi Maru Pop", label: "はちまるポップ", spec: "", group: "日本語" },
  { name: "Playfair Display", label: "Playfair（英字）", spec: "wght@400;700;900", group: "英字" },
  { name: "Cinzel", label: "Cinzel（英字ローマン）", spec: "wght@400;700;900", group: "英字" },
  { name: "Cinzel Decorative", label: "Cinzel Decorative", spec: "wght@400;700;900", group: "英字" },
  { name: "Cormorant Garamond", label: "Cormorant Garamond", spec: "wght@400;700", group: "英字" },
  { name: "Abril Fatface", label: "Abril Fatface", spec: "", group: "英字" },
  { name: "Montserrat", label: "Montserrat", spec: "wght@400;700;900", group: "英字" },
  { name: "Oswald", label: "Oswald", spec: "wght@400;700", group: "英字" },
  { name: "Bebas Neue", label: "Bebas Neue", spec: "", group: "英字" },
  { name: "Righteous", label: "Righteous", spec: "", group: "英字" },
  { name: "Orbitron", label: "Orbitron", spec: "wght@400;700;900", group: "英字" },
  { name: "Pinyon Script", label: "筆記体 Pinyon", spec: "", group: "英字" },
  { name: "Great Vibes", label: "筆記体 Great Vibes", spec: "", group: "英字" },
  { name: "Allura", label: "筆記体 Allura", spec: "", group: "英字" },
  { name: "Alex Brush", label: "筆記体 Alex Brush", spec: "", group: "英字" },
  { name: "Sacramento", label: "筆記体 Sacramento", spec: "", group: "英字" },
  { name: "Dancing Script", label: "筆記体 Dancing", spec: "wght@400;700", group: "英字" },
  { name: "Lobster", label: "Lobster", spec: "", group: "英字" },
  { name: "Pacifico", label: "Pacifico", spec: "", group: "英字" },
];

/** Google Fonts を使われたときだけ読み込む */
const fontLinks = new Map<string, Promise<void>>();
function ensureFont(name: string): Promise<void> {
  const f = FONTS.find((x) => x.name === name);
  if (!f) return Promise.resolve();
  let pr = fontLinks.get(name);
  if (!pr) {
    pr = new Promise<void>((resolve) => {
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, "+")}${f.spec ? ":" + f.spec : ""}&display=swap`;
      l.onload = () => resolve();
      l.onerror = () => resolve();
      document.head.appendChild(l);
    });
    fontLinks.set(name, pr);
  }
  return pr;
}

const INITIAL_TEXTS: TextItem[] = [
  { text: "", size: 12, font: "Noto Serif JP", color: "#f6dc92", weight: 900, curve: 0, angle: 0, x: 148.5, y: 136, ...DETAIL_DEFAULT, visible: true },
  { text: "", size: 20, font: "Noto Serif JP", color: "#ffffff", weight: 900, curve: 0, angle: 0, x: 148.5, y: 156, ...DETAIL_DEFAULT, visible: true },
  { text: "", size: 8, font: "Noto Serif JP", color: "#f6dc92", weight: 700, curve: 0, angle: 0, x: 148.5, y: 167.5, ...DETAIL_DEFAULT, visible: true },
];

function mix(c1: string, c2: string, t: number) {
  const h = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = h(c1), b = h(c2);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

function drawText(ctx: CanvasRenderingContext2D, t: TextItem) {
  if (!t.text || !t.visible) return;
  const mm = (v: number) => v * PX_PER_MM;
  const px = mm(t.size);
  ctx.save();
  ctx.font = `${t.weight} ${px}px "${t.font}", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.globalAlpha = t.opacity / 100;
  const sp = mm(t.spacing);
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in c) c.letterSpacing = `${sp}px`;
  const x = mm(t.x), y = mm(t.y);

  const paint = (str: string, fill: string | CanvasGradient) => {
    if (t.shadowBlur > 0 || t.shadowDist > 0) {
      ctx.shadowColor = t.shadowColor;
      ctx.shadowBlur = mm(t.shadowBlur);
      ctx.shadowOffsetX = mm(t.shadowDist);
      ctx.shadowOffsetY = mm(t.shadowDist);
    }
    if (t.strokeW > 0) {
      ctx.lineWidth = mm(t.strokeW) * 2;
      ctx.strokeStyle = t.strokeColor;
      ctx.strokeText(str, 0, 0);
      ctx.shadowColor = "transparent";
    }
    ctx.fillStyle = fill;
    ctx.fillText(str, 0, 0);
  };
  // ローカル座標（原点=文字のベースライン中央）でのグラデーション
  const localFill = (w: number): string | CanvasGradient => {
    if (!t.grad) return t.color;
    const a = (t.gradAngle * Math.PI) / 180;
    const hw = w / 2 + 1, hh = px * 0.5;
    const cy = -px * 0.35;
    const dx = Math.cos(a), dy = Math.sin(a);
    const r = Math.abs(dx) * hw + Math.abs(dy) * hh;
    const g = ctx.createLinearGradient(-dx * r, cy - dy * r, dx * r, cy + dy * r);
    g.addColorStop(0, t.color);
    g.addColorStop(1, t.color2);
    return g;
  };

  ctx.translate(x, y);
  ctx.rotate((t.angle * Math.PI) / 180);
  if (t.curve === 0) {
    paint(t.text, localFill(ctx.measureText(t.text).width));
  } else {
    // 湾曲: 1文字ずつ円弧上に配置（原点=文字のベースライン中央）
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    const chars = Array.from(t.text);
    const widths = chars.map((ch) => ctx.measureText(ch).width + sp);
    const total = widths.reduce((p, q) => p + q, 0);
    const arc = (Math.max(1, Math.min(360, Math.abs(t.curve))) * Math.PI) / 180;
    const R = total / arc;
    const up = t.curve > 0;
    let acc = -total / 2;
    chars.forEach((ch, i) => {
      const th = (acc + widths[i] / 2) / R;
      const frac = (acc + widths[i] / 2 + total / 2) / total;
      acc += widths[i];
      ctx.save();
      if (up) {
        ctx.translate(R * Math.sin(th), R - R * Math.cos(th));
        ctx.rotate(th);
      } else {
        ctx.translate(R * Math.sin(th), -R + R * Math.cos(th));
        ctx.rotate(-th);
      }
      paint(ch, t.grad ? mix(t.color, t.color2, frac) : t.color);
      ctx.restore();
    });
  }
  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, tasteId: string, extend: boolean, color?: string | null) {
  if (color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const t = TASTES.find((x) => x.id === tasteId) ?? TASTES[1];
  const g = ctx.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.5, h * 0.5, w * 0.8);
  g.addColorStop(0, t.c[0]);
  g.addColorStop(0.45, t.c[1]);
  g.addColorStop(1, t.c[2]);
  ctx.fillStyle = extend ? g : t.c[2];
  ctx.fillRect(0, 0, w, h);
  // 装飾（バラ・泡を円で表現）
  const dots: [number, number, number, number][] = [
    [0.15, 0.78, 0.13, 0.85], [0.86, 0.72, 0.12, 0.85],
    [0.2, 0.3, 0.035, 0.5], [0.82, 0.34, 0.045, 0.5], [0.92, 0.15, 0.03, 0.4],
  ];
  if (extend) {
    dots.forEach(([x, y, r, a]) => {
      ctx.globalAlpha = a;
      ctx.fillStyle = t.c[0];
      ctx.beginPath();
      ctx.arc(x * w, y * h, r * w, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a * 0.6;
      ctx.fillStyle = t.c[2];
      ctx.beginPath();
      ctx.arc(x * w, y * h, r * w * 0.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
}

function drawLabel(
  canvas: HTMLCanvasElement,
  opts: {
    taste: string;
    extend: boolean;
    fit: boolean;
    photo: HTMLCanvasElement | null;
    zoom: number;
    offX: number;
    offY: number;
    texts: TextItem[];
    guides: boolean;
    layer?: "all" | "noText" | "bg" | "photo" | "guide" | "info";
    bgImage?: CanvasImageSource | null;
    maskOutside?: boolean;
    blankPhoto?: boolean; // 「表示しない」: 黒塗りや仮の人型も描かず、写真だけを消す
    overflow?: boolean;
    bgZoom?: number;
    bgOffX?: number;
    bgOffY?: number;
    bgColor?: string | null;
  },
) {
  const layer = opts.layer ?? "all";
  const W = A4_W * PX_PER_MM;
  const H = A4_H * PX_PER_MM;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const mm = (v: number) => v * PX_PER_MM;

  const guideOnly = layer === "guide" || layer === "info";
  if (layer !== "photo" && !guideOnly) {
    drawBackground(ctx, W, H, opts.taste, opts.extend, opts.bgColor);
    if (opts.bgImage) {
      const bw = (opts.bgImage as HTMLImageElement).width, bh = (opts.bgImage as HTMLImageElement).height;
      const rx = opts.extend ? 0 : mm(FRONT_X), ry = opts.extend ? 0 : mm(FRONT_Y);
      const rw = opts.extend ? W : mm(FRONT_W), rh = opts.extend ? H : mm(FRONT_H);
      const k = Math.max(rw / bw, rh / bh) * (opts.bgZoom ?? 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      ctx.drawImage(opts.bgImage, rx + (rw - bw * k) / 2 + ((opts.bgOffX ?? 0) / 100) * rw, ry + (rh - bh * k) / 2 + ((opts.bgOffY ?? 0) / 100) * rh, bw * k, bh * k);
      ctx.restore();
    }
  }
  if (layer === "bg") return;

  // ボトル正面エリア（130×155mm）
  const fx = mm(FRONT_X), fy = mm(FRONT_Y), fw = mm(FRONT_W), fh = mm(FRONT_H);
  if (!opts.photo && !opts.blankPhoto && layer !== "photo" && !guideOnly) {
    ctx.fillStyle = "rgba(14,10,6,0.92)";
    ctx.fillRect(fx, fy, fw, fh);
  }

  if (opts.photo && !guideOnly) {
    const iw = opts.photo.width, ih = opts.photo.height;
    const s = opts.fit ? Math.max(fw / iw, fh / ih) : Math.min(fw / iw, fh / ih);
    const dw = iw * s * opts.zoom, dh = ih * s * opts.zoom;
    ctx.save();
    ctx.beginPath();
    if (opts.overflow) ctx.rect(0, 0, W, H);
    else ctx.rect(fx, fy, fw, fh);
    ctx.clip();
    ctx.drawImage(opts.photo, fx + (fw - dw) / 2 + (opts.offX / 100) * fw, fy + (fh - dh) / 2 + (opts.offY / 100) * fh, dw, dh);
    ctx.restore();
  } else if (!opts.blankPhoto && layer !== "photo" && !guideOnly) {
    ctx.fillStyle = "#3a2d22";
    ctx.beginPath();
    ctx.ellipse(W / 2, mm(80), mm(24), mm(30), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0a0806";
    ctx.beginPath();
    ctx.moveTo(mm(110), mm(140));
    ctx.bezierCurveTo(mm(116), mm(108), mm(181), mm(108), mm(187), mm(140));
    ctx.fill();
  }

  if (layer === "all") opts.texts.forEach((t) => drawText(ctx, t));
  if (layer === "photo") return;

  if (!opts.guides) {
    if (opts.maskOutside) {
      // ガイド非表示でも、印刷範囲（黒枠）の外側をマスク表示
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.rect(fx, fy, fw, fh);
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.fill("evenodd");
      ctx.restore();
      ctx.strokeStyle = "rgba(232,195,106,0.95)";
      ctx.lineWidth = mm(0.8);
      ctx.strokeRect(fx, fy, fw, fh);
    }
    return;
  }

  if (layer === "guide") {
    if (outlineImg && outlineImg.complete && outlineImg.naturalWidth > 0) ctx.drawImage(outlineImg, 0, 0, W, H);
    return;
  }
  if (layer === "info") {
    // サイズ表記画像: 黒枠の内側は黒（写真は載せない）
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, W, H);
  }

  // ---- 推奨サイズガイド（サイズ・注意書きの案内）----
  const PINK = "#ff1e9c";
  const K = W / 297; // = PX_PER_MM
  const outlined = (txt: string, x: number, y: number, size: number, fill: string, lw = 1.1, stroke = "#000") => {
    ctx.font = `900 ${mm(size)}px "Noto Sans JP", sans-serif`;
    ctx.lineJoin = "round";
    ctx.lineWidth = mm(lw);
    ctx.strokeStyle = stroke;
    ctx.strokeText(txt, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(txt, x, y);
  };
  const LIME = "#9dff3a";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // 全面ピンク（黒枠の内側だけ抜く）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(fx, fy, fw, fh);
  ctx.fillStyle = PINK;
  ctx.fill("evenodd");
  ctx.restore();

  // ネックシールの型（淡い黄色の半円）
  ctx.fillStyle = "#ffe9a6";
  ctx.beginPath();
  ctx.ellipse(W / 2, mm(11), mm(25), mm(19), 0, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = "#fff6d0";
  ctx.lineWidth = mm(0.8);
  ctx.stroke();

  // 左右: 貼り合わせ箇所（斜めストライプ）
  const stripe = (x0: number, w0: number, y0: number, h0: number, c1: string, c2: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w0, h0);
    ctx.clip();
    ctx.fillStyle = c1;
    ctx.fillRect(x0, y0, w0, h0);
    ctx.strokeStyle = c2;
    ctx.lineWidth = mm(1.6);
    for (let t = -h0; t < w0 + h0; t += mm(3.4)) {
      ctx.beginPath();
      ctx.moveTo(x0 + t, y0);
      ctx.lineTo(x0 + t - h0, y0 + h0);
      ctx.stroke();
    }
    ctx.restore();
  };
  const SW = mm(20);
  const BH = mm(10);
  stripe(0, SW, 0, H - BH, "#ffd3ec", "#a44bd6");
  stripe(W - SW, SW, 0, H - BH, "#ffd3ec", "#a44bd6");
  // 下: 底巻き込み箇所（シアンのストライプ）
  stripe(0, W, H - BH, BH, "#ffffff", "#26c9e6");

  // 黒枠
  ctx.strokeStyle = "#000";
  ctx.lineWidth = mm(1);
  ctx.strokeRect(fx, fy, fw, fh);

  // テキスト
  outlined("ネックシール箇所(この下の模様等は隠れます)", W / 2, mm(8.6), 6.6, LIME, 1.2);
  outlined("全体  A4横サイズ / 横 297mm × 縦 210mm", W / 2, mm(42), 8.6, "#fff", 1.4);
  outlined("↑ 写真・文字はこのラインまで", W / 2, fy + mm(10), 6.6, "#fff");
  outlined("黒枠内がボトル正面に配置されます", W / 2, fy + mm(48), 5.4, "#fff", 1);
  outlined("← 横130mm × 縦155mm →", W / 2, fy + mm(106), 7.4, "#fff", 1.2);
  outlined("↓ 写真・文字はこのラインまで", W / 2, fy + fh - mm(2.5), 6.6, "#fff");
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, H - BH, W, BH);
  ctx.clip();
  outlined("ボトル底巻き込み箇所(この下の模様等は隠れます)", W / 2, H - mm(3.8), 5.4, "#fff", 1.1, "#1b8fa3");
  ctx.textAlign = "left";
  outlined("10mm↧", mm(1), H - mm(3.8), 5, "#fff", 1, "#1b8fa3");
  ctx.textAlign = "right";
  outlined("↥10mm", W - mm(1), H - mm(3.8), 5, "#fff", 1, "#1b8fa3");
  ctx.restore();
  ctx.textAlign = "center";

  // 縦書き注意書き（左右の余白）
  const rot = (txt: string, cx: number, cy: number, size: number, fill: string, stroke: string, ang: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    outlined(txt, 0, mm(size * 0.35), size, fill, 1, stroke);
    ctx.restore();
  };
  rot("※背景はA4横サイズ全面にお願いします", mm(58), mm(120), 6.2, "#fff", "#000", Math.PI / 2);
  rot("※背景はA4横サイズ全面にお願いします", W - mm(58), mm(120), 6.2, "#fff", "#000", Math.PI / 2);
  rot("-27mm- 貼り合わせ箇所 模様などズレや欠け生じる恐れ有", mm(10), mm(100), 6.2, "#fff", "#8a2fb8", Math.PI / 2);
  rot("-27mm- 貼り合わせ箇所 模様などズレや欠け生じる恐れ有", W - mm(10), mm(100), 6.2, "#fff", "#8a2fb8", Math.PI / 2);
  void K;

}

let outlineImg: HTMLImageElement | null = null;
if (typeof window !== "undefined") {
  outlineImg = new Image();
  outlineImg.src = "/design/guide-outline.png?v=3";
}

type Op =
  | { kind: "color"; x: number; y: number; tol: number; global: boolean }
  | { kind: "brush"; x: number; y: number; r: number; erase: boolean }
  | { kind: "stroke"; pts: number[]; r: number; erase: boolean }; // pts = [x0,y0,x1,y1,...]（0-1）

/** 透過操作を RGBA バッファに適用。base は元画像（復元用・色判定用） */
function applyOp(d: Uint8ClampedArray, base: Uint8ClampedArray, w: number, h: number, op: Op) {
  if (op.kind === "stroke") {
    // ペンの軌跡（点の間を補間しながら円で塗る）
    const R = op.r * w;
    const dab = (cx: number, cy: number) => {
      const x0 = Math.max(0, Math.floor(cx - R - 1)), x1 = Math.min(w - 1, Math.ceil(cx + R + 1));
      const y0 = Math.max(0, Math.floor(cy - R - 1)), y1 = Math.min(h - 1, Math.ceil(cy + R + 1));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          if (Math.hypot(x - cx, y - cy) > R) continue;
          const k = (y * w + x) * 4 + 3;
          d[k] = op.erase ? 0 : base[k];
        }
    };
    const step = Math.max(1, R / 3);
    for (let i = 0; i < op.pts.length; i += 2) {
      const cx = op.pts[i] * w, cy = op.pts[i + 1] * h;
      if (i === 0) { dab(cx, cy); continue; }
      const px = op.pts[i - 2] * w, py = op.pts[i - 1] * h;
      const n = Math.max(1, Math.ceil(Math.hypot(cx - px, cy - py) / step));
      for (let j = 1; j <= n; j++) dab(px + ((cx - px) * j) / n, py + ((cy - py) * j) / n);
    }
    return;
  }
  const sx = Math.min(w - 1, Math.max(0, Math.floor(op.x * w)));
  const sy = Math.min(h - 1, Math.max(0, Math.floor(op.y * h)));
  if (op.kind === "brush") {
    const R = op.r * w;
    const x0 = Math.max(0, Math.floor(sx - R - 1)), x1 = Math.min(w - 1, Math.ceil(sx + R + 1));
    const y0 = Math.max(0, Math.floor(sy - R - 1)), y1 = Math.min(h - 1, Math.ceil(sy + R + 1));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dist = Math.hypot(x - sx, y - sy);
        if (dist > R) continue;
        const k = (y * w + x) * 4 + 3;
        if (op.erase) d[k] = 0;
        else d[k] = base[k];
      }
    return;
  }
  const si = (sy * w + sx) * 4;
  const sr = base[si], sg = base[si + 1], sb = base[si + 2];
  const fe = 16;
  const dd = (k: number) => Math.hypot(base[k * 4] - sr, base[k * 4 + 1] - sg, base[k * 4 + 2] - sb);
  const apply = (k: number) => {
    const a = Math.min(1, Math.max(0, (dd(k) - op.tol) / fe));
    d[k * 4 + 3] = Math.min(d[k * 4 + 3], Math.round(255 * a));
  };
  if (op.global) {
    for (let k = 0; k < w * h; k++) if (dd(k) < op.tol + fe) apply(k);
    return;
  }
  const seen = new Uint8Array(w * h);
  const st: number[] = [sy * w + sx];
  seen[sy * w + sx] = 1;
  while (st.length) {
    const k = st.pop() as number;
    apply(k);
    const x = k % w, y = (k / w) | 0;
    [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1].forEach((q) => {
      if (q >= 0 && !seen[q] && dd(q) < op.tol + fe) { seen[q] = 1; st.push(q); }
    });
  }
}

/** 背景透過: 画像の四辺の色を背景とみなし、端から連続して近い色を透明にする（強さ 0-100）*/
function removeBackground(
  img: HTMLImageElement,
  strength: number,
  ops: Op[] = [],
): HTMLCanvasElement {
  const MAX = 900;
  const sc = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * sc));
  const h = Math.max(1, Math.round(img.naturalHeight * sc));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0, w, h);
  if (strength <= 0 && ops.length === 0) return c;
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  const base = new Uint8ClampedArray(d);
  if (strength > 0) {
  // 四辺の平均色 = 背景色
  let r = 0, g = 0, b = 0, n = 0;
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
  };
  for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
  for (let y = 0; y < h; y++) { add(0, y); add(w - 1, y); }
  r /= n; g /= n; b /= n;
  const tol = (strength / 100) * 220;
  const feather = 24;
  const dist = (i: number) => Math.hypot(d[i] - r, d[i + 1] - g, d[i + 2] - b);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const k = y * w + x;
    if (seen[k]) return;
    if (dist(k * 4) >= tol + feather) return;
    seen[k] = 1;
    stack.push(k);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const k = stack.pop() as number;
    const x = k % w, y = (k / w) | 0;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  for (let k = 0; k < w * h; k++) {
    if (!seen[k]) continue;
    const dd = dist(k * 4);
    const a = Math.min(1, Math.max(0, (dd - tol) / feather));
    d[k * 4 + 3] = Math.round(d[k * 4 + 3] * a);
  }
  }
  ops.forEach((op) => applyOp(d, base, w, h, op));
  ctx.putImageData(im, 0, 0);
  return c;
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(src));
    document.body.appendChild(s);
  });
}

const btnGold: React.CSSProperties = {
  border: 0,
  borderRadius: 999,
  background: "linear-gradient(180deg,#f3d68a,#b8862e)",
  color: "#1a1205",
  fontWeight: 900,
  cursor: "pointer",
};

/** 色選び（OS標準のカラーピッカーは画面が暗くなって本当の色味が分からないため、シート内に展開する自前の選択UI） */
function hexToHsv(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(((h * 60) + 360) % 360), mx ? Math.round((d / mx) * 100) : 0, Math.round(mx * 100)];
}
function hsvToHex(h: number, s: number, v: number): string {
  const S = s / 100, V = v / 100;
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((V - V * S * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, "0");
  };
  return `#${f(5)}${f(3)}${f(1)}`;
}
const COLOR_PRESETS = ["#ffffff", "#f4efe4", "#f6dc92", "#e8c36a", "#d4a017", "#b8862e", "#ff5a5a", "#e60073", "#ff9bd2", "#ff8a3d", "#ffe14d", "#7ddc6b", "#2fa86a", "#4fd1ff", "#3a6bff", "#8a4dff", "#b0b0b8", "#6b6b73", "#2a2a2f", "#000000"];
function ColorField({ id, value, onChange }: { id: string; value: string; onChange: (hex: string) => void }) {
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value));
  const [hexText, setHexText] = useState(value);
  useEffect(() => {
    setHexText(value);
    // 外部変更（他の文字へ切替など）に追従。自分が出した値のときは色相を保つ
    if (hsvToHex(...hsv).toLowerCase() !== value.toLowerCase()) setHsv(hexToHsv(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const set = (n: [number, number, number]) => {
    setHsv(n);
    onChange(hsvToHex(...n));
  };
  const track = (bg: string): React.CSSProperties => ({ ["--cf-bg" as string]: bg } as React.CSSProperties);
  return (
    <div>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", boxSizing: "border-box", height: 44, marginTop: 4, padding: "0 10px", border: "1px solid #3a3a40", borderRadius: 8, background: "#151518", color: "#d7d1c6", cursor: "pointer", fontSize: 13 }}
      >
        <span style={{ width: 26, height: 26, borderRadius: 6, background: value, border: "1px solid #fff6", flexShrink: 0 }} />
        <span style={{ flex: 1, textAlign: "left" }}>{value.toUpperCase()}</span>
        <span aria-hidden style={{ color: GOLD }}>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div style={{ marginTop: 6, padding: 10, borderRadius: 10, background: "#101013", border: "1px solid #2f2f36", gridColumn: "1 / -1" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 6 }}>
            {COLOR_PRESETS.map((c) => (
              <button key={c} type="button" aria-label={c} onClick={() => { setHsv(hexToHsv(c)); onChange(c); }} style={{ aspectRatio: "1", borderRadius: 6, background: c, cursor: "pointer", border: value.toLowerCase() === c ? `2px solid ${GOLD}` : "1px solid #ffffff40", padding: 0 }} />
            ))}
          </div>
          <input className="cf-range" aria-label="色相" type="range" min={0} max={360} value={hsv[0]} onChange={(e) => set([Number(e.target.value), hsv[1], hsv[2]])} style={track("linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)")} />
          <input className="cf-range" aria-label="あざやかさ" type="range" min={0} max={100} value={hsv[1]} onChange={(e) => set([hsv[0], Number(e.target.value), hsv[2]])} style={track(`linear-gradient(90deg,${hsvToHex(hsv[0], 0, hsv[2])},${hsvToHex(hsv[0], 100, hsv[2])})`)} />
          <input className="cf-range" aria-label="明るさ" type="range" min={0} max={100} value={hsv[2]} onChange={(e) => set([hsv[0], hsv[1], Number(e.target.value)])} style={track(`linear-gradient(90deg,#000,${hsvToHex(hsv[0], hsv[1], 100)})`)} />
          <input
            aria-label="カラーコード"
            value={hexText}
            maxLength={7}
            onChange={(e) => {
              setHexText(e.target.value);
              if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { setHsv(hexToHsv(e.target.value)); onChange(e.target.value.toLowerCase()); }
            }}
            style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 8, height: 40, padding: "0 10px", border: "1px solid #3a3a40", borderRadius: 8, background: "#151518", color: "#f4efe4", fontSize: 14 }}
          />
        </div>
      )}
    </div>
  );
}
function Icon({ name, size = 22 }: { name: "upload" | "bg" | "text" | "eye" | "eyeOff" | "guide" | "guideOff" | "close" | "wand" | "undo" | "eraser" | "brush" | "hand" | "drop"; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "upload":
      return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="2.5" /><circle cx="12" cy="10" r="3" /><path d="M6.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" /></svg>;
    case "bg":
      return <svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-8 9" /><path d="M18 3v3M16.5 4.5h3" /></svg>;
    case "text":
      return <svg {...p}><path d="M5 6V4h14v2" /><path d="M12 4v16" /><path d="M9 20h6" /></svg>;
    case "eye":
      return <svg {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>;
    case "eyeOff":
      return <svg {...p}><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 7.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;
    case "guide":
      return <svg {...p}><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><rect x="8" y="8" width="8" height="8" rx="1" /></svg>;
    case "guideOff":
      return <svg {...p}><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M3 3l18 18" /></svg>;
    case "wand":
      return <svg {...p}><path d="m5 19 9-9" /><path d="m13 6 5 5" /><path d="M16 3v3M14.5 4.5h3M20 10v3M18.5 11.5h3M6 3v2M5 4h2" /></svg>;
    case "eraser":
      return <svg {...p}><path d="m7 21-4-4a2 2 0 0 1 0-3L14 3a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3L11 21H7Z" /><path d="m9 8 7 7M10 21h11" /></svg>;
    case "brush":
      return <svg {...p}><path d="M18.4 2.6a2 2 0 0 1 3 3L12 15l-4-4 10.4-8.4Z" /><path d="M8 11c-3 0-4 2-4 4 0 2-1 3-2 4 3 1 8 1 9-3l-3-5Z" /></svg>;
    case "hand":
      return <svg {...p}><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6m0-2V3.5a1.5 1.5 0 0 1 3 0V11m0-4a1.5 1.5 0 0 1 3 0v6m0-3a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.5-2.7L4 15.5a1.6 1.6 0 0 1 2.5-2L8 15" /></svg>;
    case "drop":
      return <svg {...p}><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" /></svg>;
    case "undo":
      return <svg {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>;
    case "close":
      return <svg {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>;
  }
}

export default function DesignPage() {
  const [tab, setTab] = useState<Tab>("2d");
  const [panel, setPanel] = useState<Panel>("ai");
  const [taste, setTaste] = useState("lux");
  const [prompt, setPrompt] = useState("");
  const [fit, setFit] = useState(true);
  const [extend, setExtend] = useState(true);
  const [photoSrc, setPhotoSrc] = useState<HTMLImageElement | null>(null);
  const [skipCut, setSkipCut] = useState(false); // 背景除去をせず、選んだ画像のまま進めると決めた
  const [cutCache, setCutCache] = useState<HTMLImageElement | null>(null); // 背景除去済みの画像（切り替えで再生成しない）
  const [bgStrength, setBgStrength] = useState(0);
  const [aiState, setAiState] = useState<"idle" | "loading">("idle");
  const [photoBackup, setPhotoBackup] = useState<HTMLImageElement | null>(null);
  const [ops, setOps] = useState<Op[]>([]);
  const [redoStack, setRedoStack] = useState<{ op: Op; to: "pend" | "ops" }[]>([]);
  const [cursorOff, setCursorOff] = useState(80); // タッチ時、ペンの位置を指よりどれだけ上にずらすか(px)
  const [pend, setPend] = useState<Op[]>([]); // 確認待ちの透過操作（連続タップ・ペンの軌跡を溜める）
  const [selMode, setSelMode] = useState<"connected" | "global" | "brush" | "restore" | "pan">("brush");
  const [seedTol, setSeedTol] = useState(40);
  const [brushPx, setBrushPx] = useState(28); // ペンの太さ（画面上の直径px。拡大しても見た目の太さは変わらない）
  const strokeRef = useRef<{ pts: number[]; cp: number[]; erase: boolean; snap: HTMLCanvasElement; rFrac: number } | null>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const [eraseZoom, setEraseZoom] = useState(100);
  const [histTick, setHistTick] = useState(0);
  const eraseCanvas = useRef<HTMLCanvasElement>(null);
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [cands, setCands] = useState<string[]>([]);
  const [candSel, setCandSel] = useState(-1);
  const [genState, setGenState] = useState<"idle" | "loading" | "simple" | "ai" | "error">("idle");
  const [zoom, setZoom] = useState(100);
  const [offX, setOffX] = useState(0);
  const [offY, setOffY] = useState(0);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [texts, setTexts] = useState<TextItem[]>(INITIAL_TEXTS);
  const [textIdx, setTextIdx] = useState(0);
  const [fontTick, setFontTick] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [toastOk, setToastOk] = useState(true);
  const [hideText, setHideText] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [guideTick, setGuideTick] = useState(0);
  const [overflow, setOverflow] = useState(true); // 写真はガイド（黒枠）で切り抜かず、全体を表示する
  const [bgZoom, setBgZoom] = useState(100);
  const [bgOffX, setBgOffX] = useState(0);
  const [bgOffY, setBgOffY] = useState(0);
  const [bgColor, setBgColor] = useState<string | null>(null);
  const sceneBg = "#000000"; // 3Dプレビューの背景は黒固定
  const [sheet3d, setSheet3d] = useState(false); // 3Dのボトルの色モーダル
  const [full3d, setFull3d] = useState(false); // 3Dの全画面表示
  useEffect(() => {
    if (!full3d) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setFull3d(false); window.setTimeout(() => window.dispatchEvent(new Event("resize")), 60); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [full3d]);
  // ---- AI合成（①写真 → ②背景と合成 → ③文字を入れて完成）----
  const [pats, setPats] = useState<(HTMLImageElement | "error")[]>([]); // おまかせの3パターン
  const [candBusy, setCandBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState<"" | "scene" | "text">("");
  const [aiScene, setAiScene] = useState<HTMLImageElement | null>(null); // ② 写真+背景の合成画像（文字なし）
  const [aiFinal, setAiFinal] = useState<HTMLImageElement | null>(null); // ③ 文字入りの完成画像
  const [aiColors, setAiColors] = useState<string[]>([]);
  const [aiMoods, setAiMoods] = useState<string[]>([]);
  const [refImg, setRefImg] = useState<HTMLImageElement | null>(null); // 背景イメージ（参考画像）
  const [infoText, setInfoText] = useState("");
  const [layout, setLayout] = useState<"" | "arch" | "rise" | "vertical">("");
  const [textStyle, setTextStyle] = useState("");
  const [textAdv, setTextAdv] = useState(false);
  const refInput = useRef<HTMLInputElement>(null);
  const [sceneRefine, setSceneRefine] = useState(false); // false=最初から作り直す / true=今の画像を元に微調整
  const [textRefine, setTextRefine] = useState(false);
  const [aiMsg, setAiMsg] = useState<{ ok: boolean; text: string } | null>(null);
  type Cmp = { busy: boolean; items: { src: string; model: string }[]; error: string };
  const [cmp, setCmp] = useState<Record<string, Cmp>>({});
  const [orderDlg, setOrderDlg] = useState(false);
  const [orderMode, setOrderMode] = useState<"" | "order" | "consult">(""); // 注文内容が決まっている／見積・相談
  const [consult, setConsult] = useState({ name: "", tel: "", note: "" });
  const [consultState, setConsultState] = useState<{ busy: boolean; err: string; no: string | null }>({ busy: false, err: "", no: null });
  useEffect(() => { if (!orderDlg) { setOrderMode(""); setConsultState({ busy: false, err: "", no: null }); } }, [orderDlg]);
  const [orderImages, setOrderImages] = useState<{ label: string; src: string }[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [precise, setPrecise] = useState(false);
  const [fontPicker, setFontPicker] = useState(false);
  const fontPrev = useRef<HTMLCanvasElement>(null);
  const [sheetDy, setSheetDy] = useState(0);
  const [sheetDragging, setSheetDragging] = useState(false);
  const sheetStartY = useRef<number | null>(null);
  const [headerH, setHeaderH] = useState(96);
  const [sheetMax, setSheetMax] = useState(300);
  // スマホのキーボード表示中: 設定シートをキーボードの上に出し、下のメニューは隠す（iOSで固定表示がずれるのを防ぐ）
  const [kb, setKb] = useState(0);
  const [vvH, setVvH] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const f = () => {
      const k = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKb(k > 80 ? k : 0);
      setVvH(vv.height);
    };
    f();
    vv.addEventListener("resize", f);
    vv.addEventListener("scroll", f);
    return () => { vv.removeEventListener("resize", f); vv.removeEventListener("scroll", f); };
  }, []);
  // キーボードが閉じたら、入力で動いたページの位置を元に戻す
  const wasKb = useRef(0);
  useEffect(() => {
    if (wasKb.current > 0 && kb === 0) {
      const id = window.setTimeout(() => {
        const a = anchorRef.current;
        if (a) window.scrollTo({ top: a.getBoundingClientRect().top + window.scrollY });
      }, 60);
      wasKb.current = kb;
      return () => window.clearTimeout(id);
    }
    wasKb.current = kb;
  }, [kb]);
  // キーボードが出たら、入力中の欄がシートの見える範囲に収まるようシート内をスクロール
  useEffect(() => {
    if (!kb) return;
    const fit = () => {
      const body = sheetBodyRef.current;
      const a = document.activeElement as HTMLElement | null;
      if (!body || !a || !body.contains(a)) return;
      const br = body.getBoundingClientRect(), ar = a.getBoundingClientRect();
      if (ar.bottom > br.bottom - 12) body.scrollTop += ar.bottom - br.bottom + 16;
      else if (ar.top < br.top + 8) body.scrollTop -= br.top - ar.top + 16;
    };
    const ids = [60, 250, 500].map((ms) => window.setTimeout(fit, ms));
    return () => ids.forEach((i) => window.clearTimeout(i));
  }, [kb, vvH]);
  const headRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const sheetHeadRef = useRef<HTMLDivElement>(null);
  const sheetBodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => { sheetBodyRef.current?.scrollTo({ top: 0 }); }, [panel]); // タブを切り替えたら一番上から表示
  const sheetFootRef = useRef<HTMLDivElement>(null);
  const [dragTarget, setDragTarget] = useState<"photo" | "bg">("photo");
  const bgInput = useRef<HTMLInputElement>(null);
  const shownTexts = hideText ? [] : texts;
  const [hidePhoto, setHidePhoto] = useState(false);
  const shownPhoto = hidePhoto ? null : photo;
  // 画面に出す内容。AI合成があるときは合成画像をそのまま全面に出す（写真・文字は合成済み）
  const aiOn = !!(aiScene || aiFinal);
  const aiView = {
    bg: aiFinal ?? aiScene ?? bgImage,
    photo: aiOn ? null : shownPhoto,
    blank: aiOn ? true : hidePhoto,
    texts: aiFinal ? [] : shownTexts,
    bgZoom: aiOn ? 1 : bgZoom / 100,
    bgOffX: aiOn ? 0 : bgOffX,
    bgOffY: aiOn ? 0 : bgOffY,
  };
  const guideCanvas = useRef<HTMLCanvasElement>(null);
  const patchText = (patch: Partial<TextItem>) =>
    setTexts((arr) => arr.map((t, i) => (i === textIdx ? { ...t, ...patch } : t)));
  const patchAt = (idx: number, fn: (t: TextItem) => Partial<TextItem>) =>
    setTexts((arr) => arr.map((t, i) => (i === idx ? { ...t, ...fn(t) } : t)));

  // --- ドラッグで移動 / ピンチ・ホイールでサイズ変更 ---
  const textsRef = useRef(texts);
  textsRef.current = texts;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ idx: number; mode: "drag" | "pinch"; dx: number; dy: number; d0: number; s0: number; photo?: boolean; bg?: boolean; ox?: number; oy?: number } | null>(null);
  const activeRef = useRef<Panel | null>(null);
  const textIdxRef = useRef(0);
  const photoRef = useRef({ zoom: 100, offX: 0, offY: 0, has: false });
  const bgRef = useRef({ zoom: 100, offX: 0, offY: 0, has: false, target: "photo" as "photo" | "bg", extend: true });
  const measureCtx = useRef<CanvasRenderingContext2D | null>(null);

  const toMM = (e: { clientX: number; clientY: number }) => {
    const r = (labelCanvas.current as HTMLCanvasElement).getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * A4_W, y: ((e.clientY - r.top) / r.height) * A4_H };
  };
  const hitText = (mx: number, my: number) => {
    if (!measureCtx.current) measureCtx.current = document.createElement("canvas").getContext("2d");
    const ctx = measureCtx.current as CanvasRenderingContext2D;
    for (let i = textsRef.current.length - 1; i >= 0; i--) {
      const t = textsRef.current[i];
      if (!t.text) continue;
      ctx.font = `${t.weight} ${t.size * PX_PER_MM}px "${t.font}", serif`;
      const w = ctx.measureText(t.text).width / PX_PER_MM;
      const pad = 3;
      if (mx >= t.x - w / 2 - pad && mx <= t.x + w / 2 + pad && my >= t.y - t.size - pad && my <= t.y + t.size * 0.3 + pad) return i;
    }
    return -1;
  };
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  // 操作できる対象は、開いている設定（アップロード=写真 / 背景 / 文字=選択中の文字1〜3）だけ
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const act = activeRef.current;
    if (!act) return;
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      const d0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      if (act === "upload" && photoRef.current.has) gesture.current = { idx: -1, mode: "pinch", photo: true, dx: 0, dy: 0, d0, s0: photoRef.current.zoom };
      else if (act === "ai" && bgRef.current.has) gesture.current = { idx: -1, mode: "pinch", photo: true, bg: true, dx: 0, dy: 0, d0, s0: bgRef.current.zoom };
      else if (act === "text") gesture.current = { idx: textIdx, mode: "pinch", dx: 0, dy: 0, d0, s0: textsRef.current[textIdx].size };
      else gesture.current = null;
      return;
    }
    const m = toMM(e);
    if (act === "upload" && photoRef.current.has) {
      gesture.current = { idx: -1, mode: "drag", photo: true, dx: m.x, dy: m.y, d0: 0, s0: 0, ox: photoRef.current.offX, oy: photoRef.current.offY };
    } else if (act === "ai" && bgRef.current.has) {
      gesture.current = { idx: -1, mode: "drag", photo: true, bg: true, dx: m.x, dy: m.y, d0: 0, s0: 0, ox: bgRef.current.offX, oy: bgRef.current.offY };
    } else if (act === "text") {
      const t = textsRef.current[textIdx];
      gesture.current = { idx: textIdx, mode: "drag", dx: m.x - t.x, dy: m.y - t.y, d0: 0, s0: t.size };
    } else gesture.current = null;
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.photo && g.bg) {
      if (g.mode === "pinch" && pointers.current.size >= 2) {
        const [a, b] = Array.from(pointers.current.values());
        setBgZoom(clamp(Math.round(g.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / g.d0)), 20, 400));
      } else if (g.mode === "drag") {
        const m = toMM(e);
        const rw = bgRef.current.extend ? A4_W : FRONT_W, rh = bgRef.current.extend ? A4_H : FRONT_H;
        setBgOffX(clamp(Math.round((g.ox ?? 0) + ((m.x - g.dx) / rw) * 100), -200, 200));
        setBgOffY(clamp(Math.round((g.oy ?? 0) + ((m.y - g.dy) / rh) * 100), -200, 200));
      }
      return;
    }
    if (g.photo) {
      if (g.mode === "pinch" && pointers.current.size >= 2) {
        const [a, b] = Array.from(pointers.current.values());
        setZoom(clamp(Math.round(g.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / g.d0)), 20, 300));
      } else if (g.mode === "drag") {
        const m = toMM(e);
        setOffX(clamp(Math.round((g.ox ?? 0) + ((m.x - g.dx) / FRONT_W) * 100), -200, 200));
        setOffY(clamp(Math.round((g.oy ?? 0) + ((m.y - g.dy) / FRONT_H) * 100), -200, 200));
      }
      return;
    }
    if (g.mode === "pinch" && pointers.current.size >= 2) {
      const [a, b] = Array.from(pointers.current.values());
      const ratio = Math.hypot(a.x - b.x, a.y - b.y) / g.d0;
      patchAt(g.idx, () => ({ size: clamp(Math.round(g.s0 * ratio), 3, 50) }));
    } else if (g.mode === "drag") {
      const m = toMM(e);
      patchAt(g.idx, () => ({ x: clamp(Math.round(m.x - g.dx), 0, A4_W), y: clamp(Math.round(m.y - g.dy), 0, A4_H) }));
    }
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2 && gesture.current?.mode === "pinch") gesture.current = null;
    if (pointers.current.size === 0) gesture.current = null;
  };
  const [threeStarted, setThreeStarted] = useState(false);
  const [threeError, setThreeError] = useState("");

  const labelCanvas = useRef<HTMLCanvasElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  // タブ（写真／背景／文字）を開いているあいだは、そのステップの結果をプレビューに出す
  const peek = sheetOpen && tab === "2d" ? panel : null;
  // 何もつくっていない最初の状態は、サイズ・注意事項のガイド画像を出す
  const [guideInfo, setGuideInfo] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const i = new Image();
    i.onload = () => setGuideInfo(i);
    i.src = "/design/guide-info.jpg";
  }, []);
  const showInfo = !!guideInfo && !photoSrc && !aiScene && !aiFinal;
  const render = useCallback(() => {
    if (!labelCanvas.current) return;
    if (showInfo && guideInfo) {
      const lc = labelCanvas.current;
      lc.width = A4_W * PX_PER_MM; lc.height = A4_H * PX_PER_MM;
      lc.getContext("2d")?.drawImage(guideInfo, 0, 0, lc.width, lc.height);
      return;
    }
    const base = { taste, extend, zoom: zoom / 100, offX, offY, bgColor, overflow, guides: false };
    if (peek === "upload") {
      // ① 写真: 選んだ画像（または背景除去した画像）だけを、市松模様の上に表示
      const c = document.createElement("canvas");
      c.width = 60; c.height = 40;
      const x = c.getContext("2d");
      if (x) {
        for (let i = 0; i < 10; i++) for (let j = 0; j < 7; j++) { x.fillStyle = (i + j) % 2 ? "#3a3a40" : "#2a2a2f"; x.fillRect(i * 6, j * 6, 6, 6); }
      }
      const lc = labelCanvas.current;
      const cx = lc.getContext("2d");
      if (cx) {
        if (!lc.width || !lc.height) { lc.width = A4_W * PX_PER_MM; lc.height = A4_H * PX_PER_MM; }
        cx.clearRect(0, 0, lc.width, lc.height);
        cx.drawImage(c, 0, 0, lc.width, lc.height);
        if (shownPhoto) {
          const k = Math.min(lc.width / shownPhoto.width, lc.height / shownPhoto.height);
          const dw = shownPhoto.width * k, dh = shownPhoto.height * k;
          cx.drawImage(shownPhoto, (lc.width - dw) / 2, (lc.height - dh) / 2, dw, dh);
        }
      }
    } else if (peek === "ai") {
      // ② 背景: 背景と合成した画像（文字なし）
      drawLabel(labelCanvas.current, aiScene
        ? { ...base, fit, photo: null, blankPhoto: true, texts: [], bgImage: aiScene, bgZoom: 1, bgOffX: 0, bgOffY: 0 }
        : { ...base, fit, photo: shownPhoto, blankPhoto: hidePhoto, texts: [], bgImage, bgZoom: bgZoom / 100, bgOffX, bgOffY });
    } else {
      drawLabel(labelCanvas.current, { ...base, fit, photo: aiView.photo, blankPhoto: aiView.blank, texts: aiView.texts, bgImage: aiView.bg, bgZoom: aiView.bgZoom, bgOffX: aiView.bgOffX, bgOffY: aiView.bgOffY });
    }
  }, [taste, extend, fit, shownPhoto, hidePhoto, zoom, offX, offY, shownTexts, bgImage, bgZoom, bgOffX, bgOffY, bgColor, overflow, fontTick, aiScene, aiFinal, peek, showInfo, guideInfo]);

  // ガイド（線だけの画像）は写真・文字とは別の固定レイヤー（常に画像の上）。内容が変わるのは ON/OFF のときだけ
  useEffect(() => {
    if (guideCanvas.current)
      drawLabel(guideCanvas.current, { taste: "lux", extend: true, fit: true, photo: null, zoom: 1, offX: 0, offY: 0, texts: [], overflow: false, guides: showGuide, layer: "guide" });
    // 透かしマスク（プレビュー専用。保存する画像には入らない）
    const c = guideCanvas.current;
    const ctx = c?.getContext("2d");
    if (c && ctx) {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,.2)";
      ctx.strokeStyle = "rgba(0,0,0,.18)";
      ctx.lineWidth = 2;
      ctx.font = `900 ${6 * PX_PER_MM}px "Noto Sans JP", sans-serif`;
      ctx.textAlign = "center";
      ctx.rotate(-Math.PI / 6);
      for (let yy = -c.width * 0.2; yy < c.width * 1.1; yy += 30 * PX_PER_MM)
        for (let xx = -c.width * 0.3; xx < c.width * 1.3; xx += 78 * PX_PER_MM) {
          ctx.strokeText("オリシャンプロダクト", xx, yy);
          ctx.fillText("オリシャンプロダクト", xx, yy);
        }
      ctx.restore();
    }
  }, [showGuide, fontTick, guideTick]);

  // ガイド画像の読み込みが描画より遅れた場合に、読み込み完了で描き直す
  useEffect(() => {
    const img = outlineImg;
    if (!img || (img.complete && img.naturalWidth > 0)) return;
    const on = () => setGuideTick((n) => n + 1);
    img.addEventListener("load", on);
    return () => img.removeEventListener("load", on);
  }, []);

  useEffect(() => {
    const c = labelCanvas.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      const act = activeRef.current;
      const dir = e.deltaY < 0 ? 1 : -1;
      if (act === "upload" && photoRef.current.has) {
        e.preventDefault();
        setZoom((z) => clamp(z + dir * 5, 20, 300));
      } else if (act === "ai" && bgRef.current.has) {
        e.preventDefault();
        setBgZoom((z) => clamp(z + dir * 5, 20, 400));
      } else if (act === "text") {
        e.preventDefault();
        patchAt(textIdxRef.current, (t) => ({ size: clamp(t.size + dir, 3, 50) }));
      }
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 使用中フォントを読み込み、完了後に再描画
  useEffect(() => {
    const uniq = Array.from(new Set(texts.map((t) => `${t.font}|${t.weight}`)));
    Promise.all(
      uniq.map(async (k) => {
        const [name, w] = k.split("|");
        await ensureFont(name);
        await document.fonts?.load(`${w} 20px "${name}"`, "Aあ1");
      }),
    ).then(() => setFontTick((n) => n + 1));
  }, [texts]);

  useEffect(() => {
    if (outlineImg && !outlineImg.complete) outlineImg.addEventListener("load", () => setFontTick((n) => n + 1), { once: true });
  }, []);

  // 連続した操作（スライダー・ドラッグ）は 1フレームに1回だけ描画する
  useEffect(() => {
    const id = requestAnimationFrame(render);
    return () => cancelAnimationFrame(id);
  }, [render]);
  useEffect(() => {
    document.fonts?.ready.then(() => setFontTick((n) => n + 1));
  }, []);

  const onPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ""; // 同じ写真を選び直しても反応するように
    if (!f) return;
    const img = new Image();
    img.onload = () => { setRedoStack([]); setOps([]); setBgStrength(0); setHidePhoto(false); setPend([]); setPhotoBackup(null); setCutCache(null); setSkipCut(false); setPhotoSrc(img); resetFrom("photo"); };
    img.src = URL.createObjectURL(f);
  };

  // AIで背景を除去（OpenAI）。元の写真は photoBackup に保持して「元に戻す」で復元できる
  const aiRemoveBg = async () => {
    if (!photoSrc || aiState === "loading") return;
    setAiState("loading");
    try {
      const k = Math.min(1, 1280 / Math.max(photoSrc.width, photoSrc.height));
      const c = document.createElement("canvas");
      c.width = Math.round(photoSrc.width * k);
      c.height = Math.round(photoSrc.height * k);
      const cx = c.getContext("2d");
      if (!cx) throw new Error("canvas");
      cx.fillStyle = "#fff";
      cx.fillRect(0, 0, c.width, c.height);
      cx.drawImage(photoSrc, 0, 0, c.width, c.height);
      const r = await fetch("/api/remove-background", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: c.toDataURL("image/jpeg", 0.92) }) });
      const j = (await r.json().catch(() => ({}))) as { image?: string; error?: string };
      if (!r.ok || !j.image) throw new Error(j.error ?? "背景除去に失敗しました");
      const img = new Image();
      await new Promise<void>((ok, ng) => { img.onload = () => ok(); img.onerror = () => ng(new Error("結果の画像を読み込めませんでした")); img.src = j.image as string; });
      setPhotoBackup((b) => b ?? photoSrc);
      setCutCache(img);
      setRedoStack([]); setOps([]); setBgStrength(0); setPend([]);
      setPhotoSrc(img);
      resetFrom("photo");
      setToast("AIで背景を除去しました");
    } catch (e) {
      setToast(e instanceof Error ? e.message : "背景除去に失敗しました");
    }
    setAiState("idle");
    window.setTimeout(() => setToast(""), 4000);
  };

  // 背景透過（スライダー操作に追従）
  useEffect(() => {
    if (!photoSrc) {
      setPhoto(null);
      return;
    }
    const t = window.setTimeout(() => setPhoto(removeBackground(photoSrc, bgStrength, ops)), 60);
    return () => window.clearTimeout(t);
  }, [photoSrc, bgStrength, ops]);

  // 確認待ちの透過操作（現在のモード・範囲設定から組み立てる）
  // 精密モードに出す範囲 = プレビュー（ラベル）上で実際に見えている写真の範囲（写真座標 0-1）
  const view = (() => {
    const full = { vx: 0, vy: 0, vw: 1, vh: 1 };
    if (!photo) return full;
    const iw = photo.width, ih = photo.height;
    const sc = fit ? Math.max(FRONT_W / iw, FRONT_H / ih) : Math.min(FRONT_W / iw, FRONT_H / ih);
    const dw = iw * sc * (zoom / 100), dh = ih * sc * (zoom / 100);
    const left = FRONT_X + (FRONT_W - dw) / 2 + (offX / 100) * FRONT_W;
    const top = FRONT_Y + (FRONT_H - dh) / 2 + (offY / 100) * FRONT_H;
    const [cl, ct, cr, cb] = overflow ? [0, 0, A4_W, A4_H] : [FRONT_X, FRONT_Y, FRONT_X + FRONT_W, FRONT_Y + FRONT_H];
    const l = Math.max(left, cl), t = Math.max(top, ct), r = Math.min(left + dw, cr), b = Math.min(top + dh, cb);
    if (r - l < 1 || b - t < 1) return full;
    return { vx: (l - left) / dw, vy: (t - top) / dh, vw: (r - l) / dw, vh: (b - t) / dh };
  })();
  const viewRef = useRef(view);
  viewRef.current = view;

  // 透過編集用プレビュー: 見えている範囲だけを表示。確認待ちの対象を赤（復元は緑）で重ねる
  useEffect(() => {
    const c = eraseCanvas.current;
    if (!c || !photo) return;
    const v = viewRef.current;
    const pw = photo.width, ph = photo.height;
    const sx = Math.round(v.vx * pw), sy = Math.round(v.vy * ph);
    const cw = Math.max(1, Math.round(v.vw * pw)), ch = Math.max(1, Math.round(v.vh * ph));
    c.width = cw;
    c.height = ch;
    const x = c.getContext("2d", { willReadFrequently: true });
    if (!x) return;
    x.clearRect(0, 0, cw, ch);
    x.drawImage(photo, sx, sy, cw, ch, 0, 0, cw, ch);
    if (pend.length === 0 || !photoSrc) return;
    // 全体（写真サイズ）で選択範囲を計算し、見えている範囲だけ重ねる
    const fc = document.createElement("canvas");
    fc.width = pw;
    fc.height = ph;
    const fx = fc.getContext("2d", { willReadFrequently: true });
    if (!fx) return;
    fx.drawImage(photo, 0, 0);
    const cur = fx.getImageData(0, 0, pw, ph);
    const t = document.createElement("canvas");
    t.width = pw;
    t.height = ph;
    const tx = t.getContext("2d", { willReadFrequently: true });
    if (!tx) return;
    tx.drawImage(photoSrc, 0, 0, pw, ph);
    const base = tx.getImageData(0, 0, pw, ph).data;
    const next = new Uint8ClampedArray(cur.data);
    pend.forEach((o) => applyOp(next, base, pw, ph, o));
    const ov = fx.createImageData(pw, ph);
    for (let k = 0; k < pw * ph; k++) {
      const da = next[k * 4 + 3] - cur.data[k * 4 + 3];
      if (da < -10) { ov.data[k * 4] = 255; ov.data[k * 4 + 1] = 30; ov.data[k * 4 + 2] = 30; ov.data[k * 4 + 3] = 215; }
      else if (da > 10) { ov.data[k * 4] = 40; ov.data[k * 4 + 1] = 220; ov.data[k * 4 + 2] = 90; ov.data[k * 4 + 3] = 215; }
    }
    const o = document.createElement("canvas");
    o.width = pw;
    o.height = ph;
    o.getContext("2d")?.putImageData(ov, 0, 0);
    x.drawImage(o, sx, sy, cw, ch, 0, 0, cw, ch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, precise, pend]);


  // フォント選択中のライブプレビュー
  useEffect(() => {
    if (!fontPicker || !fontPrev.current) return;
    drawLabel(fontPrev.current, { taste, extend, fit, photo: aiView.photo, blankPhoto: aiView.blank, zoom: zoom / 100, offX, offY, texts: aiView.texts, bgImage: aiView.bg, bgZoom: aiView.bgZoom, bgOffX: aiView.bgOffX, bgOffY: aiView.bgOffY, bgColor, overflow, guides: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontPicker, taste, extend, fit, shownPhoto, hidePhoto, zoom, offX, offY, shownTexts, bgImage, bgZoom, bgOffX, bgOffY, bgColor, overflow, fontTick, aiScene, aiFinal]);

  // 背景画像の生成（AI API → 未設定なら簡易生成）
  const generateBg = useCallback(async () => {
    setGenState("loading");
    setCands([]);
    setCandSel(-1);
    try {
      const r = await fetch("/api/generate-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, taste: TASTES.find((t) => t.id === taste)?.name, n: 3 }),
      });
      if (r.ok) {
        const j = (await r.json()) as { images: string[] };
        setCands(j.images);
        setGenState("ai");
        return;
      }
    } catch {
      /* フォールバックへ */
    }
    // 簡易生成: テイスト配色 + プロンプトから擬似乱数でボケ・光を描く
    let seed = Array.from(prompt).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) + Date.now() % 1000;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pal = (TASTES.find((t) => t.id === taste) ?? TASTES[1]).c;
    const out: string[] = [];
    for (let v = 0; v < 3; v++) {
      const c = document.createElement("canvas");
      c.width = 960;
      c.height = 680;
      const x = c.getContext("2d") as CanvasRenderingContext2D;
      const g = x.createLinearGradient(rnd() * 960, 0, rnd() * 960, 680);
      g.addColorStop(0, pal[0]);
      g.addColorStop(0.5, pal[1]);
      g.addColorStop(1, pal[2]);
      x.fillStyle = g;
      x.fillRect(0, 0, 960, 680);
      const n = 30 + Math.floor(rnd() * 40);
      for (let i = 0; i < n; i++) {
        const rr = 10 + rnd() * (v === 1 ? 120 : 70);
        const px = rnd() * 960, py = rnd() * 680;
        const rg = x.createRadialGradient(px, py, 0, px, py, rr);
        const col = [pal[0], pal[1], "#ffffff"][Math.floor(rnd() * 3)];
        rg.addColorStop(0, col + "cc");
        rg.addColorStop(1, col + "00");
        x.fillStyle = rg;
        x.beginPath();
        x.arc(px, py, rr, 0, Math.PI * 2);
        x.fill();
      }
      out.push(c.toDataURL("image/jpeg", 0.9));
    }
    setCands(out);
    setGenState("simple");
  }, [prompt, taste]);

  const selectCand = (i: number) => {
    setCandSel(i);
    const img = new Image();
    img.onload = () => setBgImage(img);
    img.src = cands[i];
  };

  // ---------- AI合成 ----------
  const loadImg = (url: string) => new Promise<HTMLImageElement>((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error("画像を読み込めませんでした")); i.src = url; });
  const dataOf = (src: HTMLCanvasElement | HTMLImageElement, max: number, png: boolean) => {
    const w = src instanceof HTMLImageElement ? src.naturalWidth || src.width : src.width;
    const h = src instanceof HTMLImageElement ? src.naturalHeight || src.height : src.height;
    const k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext("2d");
    if (!x) throw new Error("canvas");
    if (!png) { x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(src, 0, 0, c.width, c.height);
    return png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.9);
  };
  /** 文字なし・現在の写真と背景だけの画像（AI未設定のときの簡易合成にも使う） */
  const renderBase = () => {
    const c = document.createElement("canvas");
    drawLabel(c, { taste, extend, fit, photo: hidePhoto ? null : photo, blankPhoto: hidePhoto, zoom: zoom / 100, offX, offY, texts: [], bgImage, bgZoom: bgZoom / 100, bgOffX, bgOffY, bgColor, overflow, guides: false, layer: "all" });
    return c;
  };
  const callAi = async (body: Record<string, unknown>, meta?: { model?: string }) => {
    let r: Response;
    try {
      r = await fetch("/api/ai-compose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch {
      throw new Error("サーバーに接続できませんでした（通信エラー）");
    }
    const j = (await r.json().catch(() => null)) as { image?: string; error?: string; model?: string; lambda?: { url: string; token: string; prompt: string; model: string; quality: string; size: string; kind: string } } | null;
    if (j?.lambda) {
      // 時間のかかる生成は、30秒の制限がないLambdaで行う
      const L = j.lambda;
      const t0 = Date.now();
      let lr: Response;
      try {
        lr = await fetch(L.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: L.token, prompt: L.prompt, model: L.model, quality: L.quality, size: L.size, images: body.images }) });
      } catch {
        throw new Error("AIサーバーに接続できませんでした（通信エラー）");
      }
      const lj = (await lr.json().catch(() => null)) as { image?: string; error?: string; usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number } } | null;
      void fetch("/api/ai-log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: L.token, kind: L.kind, ok: !!lj?.image, usage: lj?.usage, ms: Date.now() - t0, error: lj?.error }) }).catch(() => undefined);
      if (!lj?.image) {
        if (/safety system|safety_violations|content_policy/i.test(lj?.error ?? "")) throw new Error("AIの安全基準により、この内容では生成できませんでした。写真・プロンプト（言葉づかい）・文字を変えてお試しください");
        throw new Error(lj?.error ?? `AIから正しい応答がありませんでした（HTTP ${lr.status}）`);
      }
      if (meta) meta.model = L.model;
      return loadImg(lj.image);
    }
    if (!j) throw new Error(`サーバーから正しい応答がありませんでした（HTTP ${r.status}）。${r.status === 504 || r.status === 502 || r.status === 500 || r.status === 408 ? "処理に時間がかかりすぎた可能性があります。" : ""}`);
    if (!r.ok || !j.image) {
      // OpenAIの安全基準で拒否されたときは、英語のエラーではなく対処がわかる文にする
      if (/safety system|safety_violations|content_policy/i.test(j.error ?? "")) throw new Error("AIの安全基準により、この内容では生成できませんでした。写真・プロンプト（言葉づかい）・文字を変えてお試しください");
      throw new Error(`${j.error ?? "生成に失敗しました"}（HTTP ${r.status}）`);
    }
    if (meta) meta.model = j.model ?? "";
    return loadImg(j.image);
  };
  const flash = (m: string, ok = true) => { setToast(m); setToastOk(ok); window.setTimeout(() => setToast(""), 4500); };
  const say = (ok: boolean, text: string) => { setAiMsg({ ok, text }); flash(text, ok); };
  /** 人物をガイドの内側の枠（ボトル正面）の中に先に配置した 3:2 のレイアウト画像。AIには位置を変えさせない */
  const layoutOf = (src: HTMLCanvasElement | HTMLImageElement) => {
    const W = 1536, H = 1024;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    if (!x) throw new Error("canvas");
    x.fillStyle = "#8a8a8a";
    x.fillRect(0, 0, W, H);
    // 内側の枠は縦26〜95%・横29〜71%。上辺は厳守するので、上は30%から・左右は枠の内側に余白を取って収める
    const bx = W * 0.31, bw = W * 0.38, by = H * 0.3, bh = H * 0.64;
    const k = Math.min(bw / src.width, bh / src.height);
    const dw = src.width * k, dh = src.height * k;
    x.drawImage(src, bx + (bw - dw) / 2, by + (bh - dh), dw, dh); // 枠の下寄せ
    return c.toDataURL("image/jpeg", 0.92);
  };
  /** ② 写真 + 背景イメージ → 合成画像 */
  const runScene = async (): Promise<HTMLImageElement | null> => {
    if (!photo) { flash("先に「写真・ロゴ」で写真を選んでください"); setPanel("upload"); return null; }
    setAiBusy("scene");
    setAiMsg(null);
    let out: HTMLImageElement | null = null;
    try {
      const refine = sceneRefine && !!aiScene;
      const images = refine ? [dataOf(aiScene as HTMLImageElement, 1280, false), dataOf(photo, 1024, true)] : [layoutOf(photo)];
      const ref = refImg ?? bgImage; // 画像を選んだときだけ画像を渡す。テイストを選んだときはイメージ（言葉）だけ渡す
      if (!refine && ref) images.push(dataOf(ref, 1024, false));
      const tasteHint = !refine && !ref ? (() => { const t = TASTES.find((x) => x.id === taste); return t ? `${t.name}（主な色: ${t.c.join("・")}）` : ""; })() : "";
      const colors = aiColors;
      out = await callAi({ mode: "scene", images, prompt, colors, moods: aiMoods, refine, placed: !refine, tasteHint });
      say(true, "AIで写真と背景を合成しました");
    } catch (e) {
      const keep = sceneRefine && !!aiScene; // 微調整に失敗したときは、今の画像をそのまま残す
      if (!keep) { try { out = await loadImg(renderBase().toDataURL("image/jpeg", 0.9)); } catch { out = null; } }
      say(false, `AI合成に失敗しました: ${e instanceof Error ? e.message : ""}　→ ${keep ? "今の画像のままです" : "写真と背景を重ねた簡易表示にしています"}`);
    }
    if (out) { setAiScene(out); resetFrom("scene"); }
    setAiBusy("");
    return out;
  };
  /** おまかせと同じ入力（ガイド・写真・背景イメージ・色味・雰囲気・文字）で、ChatGPT / Gemini それぞれ1枚作る（違いを比べるため） */
  const runCompare = async (provider: "openai" | "gemini", model: string) => {
    if (!photo) { flash("先に「写真・ロゴ」で写真を選んでください", false); setPanel("upload"); return; }
    setAiMsg(null);
    setCmp((c) => ({ ...c, [model]: { busy: true, items: [], error: "" } }));
    try {
      const guide = await loadImg("/design/guide-info.jpg");
      const ref = refImg ?? bgImage;
      const imgs = [dataOf(guide, 1280, false), dataOf(photo, 1024, true)];
      if (ref) imgs.push(dataOf(ref, 1024, false));
      const meta: { model?: string } = {};
      const img = await callAi({ mode: "simple", images: imgs, prompt, colors: aiColors, moods: aiMoods, text: infoText.trim(), tasteHint: "", provider, model }, meta);
      setCmp((c) => ({ ...c, [model]: { busy: false, items: [{ src: img.src, model: meta.model ?? model }], error: "" } }));
    } catch (e) {
      setCmp((c) => ({ ...c, [model]: { busy: false, items: [], error: e instanceof Error ? e.message : "生成に失敗しました" } }));
    }
  };
  const pickCompare = async (src: string) => {
    const img = await loadImg(src);
    pickCandidate(img);
    say(true, "選んだ画像にしました");
  };
  /** ③ 合成画像 + 文字情報 → 文字入りの完成画像 */
  const runText = async (base?: HTMLImageElement | null) => {
    const text = infoText.trim();
    const refining = textRefine && !!aiFinal && !base;
    if (refining && !textStyle.trim()) { flash("修正したい内容をプロンプトに入力してください"); return; }
    if (!refining && !text) { flash("文字を入力してください"); return; }
    setAiBusy("text");
    setAiMsg(null);
    try {
      const refine = textRefine && !!aiFinal && !base;
      const src = refine ? (aiFinal as HTMLImageElement) : (base ?? aiScene ?? (await loadImg(renderBase().toDataURL("image/jpeg", 0.9))));
      const img = await callAi({ mode: "text", images: refine && aiScene ? [dataOf(src, 1280, false), dataOf(aiScene, 1280, false)] : photo ? [dataOf(src, 1280, false), dataOf(photo, 1024, true)] : [dataOf(src, 1280, false)], text, layout, style: textStyle, refine });
      setAiFinal(img);
      if (!aiScene && !base) setAiScene(src);
      say(true, "文字を入れた完成画像を作成しました");
    } catch (e) {
      if (textRefine && aiFinal && !base) { say(false, `AI生成に失敗しました: ${e instanceof Error ? e.message : ""}　→ 今の画像のままです`); setAiBusy(""); return; }
      // AIが使えないときは、通常の文字レイヤーで入れる
      // 黒枠（横130×縦155mm）の内側に収まるよう、文字の幅に合わせて大きさを自動で小さくする
      const preset = { arch: { curve: 110, angle: 0, x: 148.5, y: 78, max: 110 }, rise: { curve: 0, angle: -10, x: 148.5, y: 150, max: 115 }, vertical: { curve: 0, angle: 90, x: 200, y: 122, max: 130 } }[layout || "arch"];
      const mctx = document.createElement("canvas").getContext("2d");
      let size = 14;
      if (mctx) {
        mctx.font = `900 ${14 * PX_PER_MM}px "Noto Serif JP", serif`;
        const w = mctx.measureText(text).width / PX_PER_MM;
        if (w > preset.max) size = Math.max(4, Math.floor((14 * preset.max) / w * 10) / 10);
      }
      const { max: _max, ...pos } = preset;
      void _max;
      setTexts((a) => a.map((t, i) => (i === 0 ? { ...t, text, size, ...pos, visible: true } : { ...t, text: "" })));
      setHideText(false);
      setAiFinal(null);
      say(false, `AI生成に失敗しました: ${e instanceof Error ? e.message : ""}　→ 通常の文字として入れました`);
    }
    setAiBusy("");
  };
  /** おまかせ：Gemini風にシンプルな指示で3パターン作り、お客様に選んでもらう */
  const runCandidates = async () => {
    if (!photo) { flash("先に「写真・ロゴ」で写真を選んでください", false); setPanel("upload"); return; }
    setCandBusy(true);
    setPats([]);
    setAiMsg(null);
    try {
      const guide = await loadImg("/design/guide-info.jpg");
      const ref = refImg ?? bgImage;
      const imgs = [dataOf(guide, 1280, false), dataOf(photo, 1024, true)];
      if (ref) imgs.push(dataOf(ref, 1024, false));
      const hints = ["中央にドーンと被写体を大きく、放射状の光とキラキラで華やかに", "被写体を囲む装飾フレームやリボン・花火などで豪華に", "シンプルで洗練された、高級感のある落ち着いたデザイン"];
      const res = await Promise.allSettled(hints.map((h) => callAi({ mode: "simple", images: imgs, prompt, colors: aiColors, moods: aiMoods, text: infoText.trim(), tasteHint: h })));
      const out = res.map((r) => (r.status === "fulfilled" ? r.value : "error" as const));
      setPats(out);
      const firstErr = res.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      if (out.every((o) => o === "error")) say(false, `AI作成に失敗しました: ${firstErr?.reason instanceof Error ? firstErr.reason.message : ""}`);
      else say(true, "3パターンできました。気に入ったものを選んでください");
    } catch (e) {
      say(false, `AI作成に失敗しました: ${e instanceof Error ? e.message : ""}`);
    }
    setCandBusy(false);
  };
  const pickCandidate = (img: HTMLImageElement) => { setAiScene(img); setAiFinal(img); setTexts(INITIAL_TEXTS); setHideText(false); };
  const runAuto = async () => {
    const scene = await runScene();
    if (scene && infoText.trim()) await runText(scene);
  };
  const clearAi = () => { setAiScene(null); setAiFinal(null); };
  /** 前のステップを変えたら、その先（背景の合成・文字入れ）をリセットする */
  const resetFrom = (from: "photo" | "bg" | "scene" | "text") => {
    const clearScene = from === "photo" || from === "bg";
    const had = !!(aiFinal || (clearScene && aiScene) || texts.some((t) => t.text));
    if (clearScene) setAiScene(null);
    setAiFinal(null);
    setTexts(INITIAL_TEXTS);
    setHideText(false);
    if (clearScene) setAiMsg(null);
    if (had && from === "photo") flash("写真を変えたので、背景の合成と文字入れをリセットしました");
    if (had && from === "bg") flash("背景イメージを変えたので、背景の合成と文字入れをリセットしました");
    if (had && from === "text") flash("文字の配置を変えたので、文字入れの結果をリセットしました");
  };
  const pickRef = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const i = new Image();
    i.onload = () => { setRefImg(i); setBgImage(i); setCandSel(-1); resetFrom("bg"); }; // 選んだ背景に置き換えて表示
    i.src = URL.createObjectURL(f);
  };
  const toggleIn = (arr: string[], v: string, max: number) => (arr.includes(v) ? arr.filter((x) => x !== v) : arr.length >= max ? [...arr.slice(1), v] : [...arr, v]);

  // 「画像を保存」→ 管理画面へ登録（仮: localStorage）
  const registerDesign = useCallback((extra: Record<string, unknown>): Promise<{ ok: boolean; no?: string; error?: string }> => {
    const customerName = String(extra.customerName ?? "");
    const quantity = Number(extra.quantity) || 1;
    const make = (layer: "all" | "noText" | "bg" | "photo", width: number) => {
      const big = document.createElement("canvas");
      const base = { taste, extend, fit, zoom: zoom / 100, offX, offY, bgColor, overflow, guides: false, layer };
      if (layer === "all") drawLabel(big, { ...base, photo: aiView.photo, blankPhoto: aiView.blank, texts: aiView.texts, bgImage: aiView.bg, bgZoom: aiView.bgZoom, bgOffX: aiView.bgOffX, bgOffY: aiView.bgOffY });
      else if (layer === "noText" && (aiScene || aiFinal)) drawLabel(big, { ...base, photo: null, blankPhoto: true, texts: [], bgImage: aiScene ?? aiFinal, bgZoom: 1, bgOffX: 0, bgOffY: 0 });
      else drawLabel(big, { ...base, photo, texts: [], bgImage, bgZoom: bgZoom / 100, bgOffX, bgOffY });
      if (width >= big.width) return layer === "photo" ? big.toDataURL("image/png") : big.toDataURL("image/jpeg", 0.92);
      const small = document.createElement("canvas");
      small.width = width;
      small.height = Math.round((big.height * width) / big.width);
      small.getContext("2d")?.drawImage(big, 0, 0, small.width, small.height);
      return layer === "photo" ? small.toDataURL("image/png") : small.toDataURL("image/jpeg", 0.92);
    };
    const origImg = photoBackup ?? photoSrc;
    const cutImg = photoBackup ? photoSrc : cutCache ?? photoSrc; // 背景除去をしていないときは、選んだ画像をそのまま入れる
    const material = (img: HTMLImageElement | null, png: boolean, width: number) => {
      if (!img) return make("photo", width);
      const k = Math.min(1, width / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      const x = c.getContext("2d");
      if (!x) return make("photo", width);
      if (!png) { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
      x.drawImage(img, 0, 0, c.width, c.height);
      return png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.92);
    };
    // 素材（オリジナル）／素材（背景除去）／文字無し／文字あり の4枚。DBの列名は従来のまま（photoOnly=オリジナル、bgOnly=背景除去）。サーバーの受信上限（約5MB）に収まる最大の解像度で送る
    let payload: Record<string, unknown> & { withText: string; noText: string; bgOnly: string; photoOnly: string; summary: string } = { summary: "", customerName, quantity, withText: "", noText: "", bgOnly: "", photoOnly: "" };
    for (const w of [1485, 1100, 800, 594]) {
      payload = {
        ...extra,
        customerName,
        quantity,
        summary: texts.filter((t) => t.visible).map((t) => t.text).filter(Boolean).join(" / "),
        withText: make("all", w),
        noText: make("noText", w),
        bgOnly: material(cutImg, true, w),
        photoOnly: material(origImg, false, w),
      };
      if (payload.withText.length + payload.noText.length + payload.bgOnly.length + payload.photoOnly.length < 5_000_000) break;
    }
    return (async () => {
      let ok = false;
      let server = false;
      let no = "";
      try {
        const r = await fetch("/api/designs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        ok = r.ok;
        server = r.ok;
        const j = (await r.json().catch(() => ({}))) as { no?: string };
        no = j.no ?? "";
      } catch {
        /* サーバー未接続 */
      }
      if (!ok) {
        // DB未接続の間はブラウザ内に仮保存
        ok = addDesign({ id: `D-${Date.now()}`, createdAt: new Date().toISOString(), summary: payload.summary, withText: payload.withText, noText: payload.noText, bgOnly: payload.bgOnly, photoOnly: payload.photoOnly });
      }
      setToast(ok ? `${extra.consult ? "見積もり・ご相談を" : "ご注文を"}受け付けました${server ? "" : "（DB未接続のためこのブラウザ内に仮保存）"}` : "登録できませんでした");
      window.setTimeout(() => setToast(""), 4000);
      return { ok, no, error: ok ? undefined : "登録できませんでした" };
    })();
  }, [taste, extend, fit, photo, zoom, offX, offY, texts, bgImage, bgZoom, bgOffX, bgOffY, bgColor, overflow, aiScene, aiFinal, hidePhoto, hideText, photoSrc, photoBackup, cutCache]);

  /** 注文の確認画面に出すデザイン画像（文字あり／素材のみ） */
  const makeOrderImages = () => {
    const mk = (layer: "all" | "photo") => {
      const big = document.createElement("canvas");
      drawLabel(big, { taste, extend, fit, photo: aiView.photo, blankPhoto: aiView.blank, zoom: zoom / 100, offX, offY, texts: aiView.texts, bgImage: aiView.bg, bgZoom: aiView.bgZoom, bgOffX: aiView.bgOffX, bgOffY: aiView.bgOffY, bgColor, overflow, guides: false, layer });
      const c = document.createElement("canvas");
      c.width = 480;
      c.height = Math.round((big.height * 480) / big.width);
      c.getContext("2d")?.drawImage(big, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.85);
    };
    try { return [{ label: "デザイン（文字あり）", src: mk("all") }]; } catch { return []; }
  };

  // ---- 元に戻す / やり直す（Ctrl+Z / Ctrl+Y）----
  const snap = { texts, ops, bgStrength, zoom, offX, offY, taste, extend, fit, bgImage, photoSrc, overflow, bgZoom, bgOffX, bgOffY, bgColor };
  type Snap = typeof snap;
  const sameSnap = (a: Snap, b: Snap) => (Object.keys(a) as (keyof Snap)[]).every((k) => a[k] === b[k]);
  const hist = useRef<{ stack: Snap[]; idx: number } | null>(null);
  if (!hist.current) hist.current = { stack: [snap], idx: 0 };
  photoRef.current = { zoom, offX, offY, has: !!shownPhoto };
  activeRef.current = sheetOpen ? panel : null;
  textIdxRef.current = textIdx;
  bgRef.current = { zoom: bgZoom, offX: bgOffX, offY: bgOffY, has: !!bgImage, target: dragTarget, extend };
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const commit = () => {
    const h = hist.current as { stack: Snap[]; idx: number };
    if (sameSnap(snapRef.current, h.stack[h.idx])) return;
    h.stack = h.stack.slice(0, h.idx + 1);
    h.stack.push(snapRef.current);
    if (h.stack.length > 100) h.stack.shift();
    h.idx = h.stack.length - 1;
    setHistTick((n) => n + 1);
  };
  useEffect(() => {
    const t = window.setTimeout(commit, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texts, ops, bgStrength, zoom, offX, offY, taste, extend, fit, bgImage, photoSrc, overflow, bgZoom, bgOffX, bgOffY]);
  const applySnap = (sn: Snap) => {
    setTexts(sn.texts); setOps(sn.ops); setBgStrength(sn.bgStrength); setZoom(sn.zoom); setOffX(sn.offX); setOffY(sn.offY);
    setTaste(sn.taste); setExtend(sn.extend); setFit(sn.fit); setBgImage(sn.bgImage); setPhotoSrc(sn.photoSrc); setOverflow(sn.overflow); setBgZoom(sn.bgZoom); setBgOffX(sn.bgOffX); setBgOffY(sn.bgOffY); setBgColor(sn.bgColor);
    setPend([]);
    setHistTick((n) => n + 1);
  };
  const undo = () => {
    commit();
    const h = hist.current as { stack: Snap[]; idx: number };
    if (h.idx > 0) { h.idx--; applySnap(h.stack[h.idx]); }
  };
  const redo = () => {
    const h = hist.current as { stack: Snap[]; idx: number };
    if (h.idx < h.stack.length - 1) { h.idx++; applySnap(h.stack[h.idx]); }
  };
  const undoRef = useRef(undo), redoRef = useRef(redo);
  undoRef.current = undo;
  redoRef.current = redo;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const el = e.target as HTMLElement;
      const typing = el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && !["range", "color", "checkbox", "radio", "button", "file"].includes((el as HTMLInputElement).type));
      if (typing) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undoRef.current(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redoRef.current(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  void histTick;

  // 3D: 初回のみ three.js / main.js を読み込む
  const startThree = useCallback(async () => {
    if (threeStarted) return;
    setThreeStarted(true);
    try {
      const w = window as unknown as { __bmLoaded?: boolean };
      if (w.__bmLoaded) return;
      w.__bmLoaded = true;
      const base = "https://unpkg.com/three@0.128.0";
      await loadScript(`${base}/build/three.min.js`);
      await loadScript(`${base}/examples/js/loaders/GLTFLoader.js`);
      await loadScript(`${base}/examples/js/controls/OrbitControls.js`);
      await loadScript(`${base}/examples/js/loaders/RGBELoader.js`);
      await loadScript("/bottle-maker/main.js");
    } catch {
      (window as unknown as { __bmLoaded?: boolean }).__bmLoaded = false;
      setThreeStarted(false);
      setThreeError("3Dの読み込みに失敗しました。通信環境を確認してください。");
    }
  }, [threeStarted]);

  // 2Dデザイン（ガイド無し）を3Dボトルへ反映
  const applyTo3D = useCallback(() => {
    const c = document.createElement("canvas");
    drawLabel(c, { taste, extend, fit, photo: aiView.photo, blankPhoto: aiView.blank, zoom: zoom / 100, offX, offY, texts: aiView.texts, bgImage: aiView.bg, bgZoom: aiView.bgZoom, bgOffX: aiView.bgOffX, bgOffY: aiView.bgOffY, bgColor, overflow, guides: false });
    c.toBlob((blob) => {
      if (!blob) return;
      const input = document.getElementById("labelUpload") as HTMLInputElement | null;
      if (!input) return;
      const dt = new DataTransfer();
      dt.items.add(new File([blob], "design.png", { type: "image/png" }));
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, "image/png");
  }, [taste, extend, fit, shownPhoto, hidePhoto, zoom, offX, offY, shownTexts, bgImage, bgZoom, bgOffX, bgOffY, bgColor, overflow, fontTick, aiScene, aiFinal]);

  const goTo3D = useCallback(async () => {
    setSheetOpen(false);
    setTab("3d");
    await startThree();
  }, [startThree]);

  // 3D は裏で先読みしておく（切り替え時の待ち時間を減らす）
  useEffect(() => {
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const run = () => void startThree();
    if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 });
    else window.setTimeout(run, 2500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2Dの編集内容を3Dへ連動（3Dの準備ができていれば、編集が落ち着いたタイミングで自動反映）
  useEffect(() => {
    if (!threeStarted) return;
    const t = window.setTimeout(() => {
      if (document.getElementById("labelUpload") && (window as unknown as { THREE?: unknown }).THREE) applyTo3D();
    }, 1200);
    return () => window.clearTimeout(t);
  }, [threeStarted, applyTo3D]);

  // スマホで入力欄を閉じたあと、キーボードで動いた表示位置を元に戻す
  useEffect(() => {
    const onOut = (e: FocusEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      window.setTimeout(() => {
        const a = document.activeElement as HTMLElement | null;
        if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
        window.scrollTo(0, 0);
      }, 120);
    };
    document.addEventListener("focusout", onOut);
    return () => document.removeEventListener("focusout", onOut);
  }, []);

  // 3Dプレビューの背景色
  useEffect(() => {
    const w = window as unknown as { setBottleBackground?: (h: string) => void; __bottleBg?: string };
    w.__bottleBg = sceneBg;
    w.setBottleBackground?.(sceneBg);
  }, [sceneBg, threeStarted, tab]);

  // 3Dタブ表示のたびに最新の2Dを反映（main.js の初期化完了を待つ）
  useEffect(() => {
    if (tab !== "3d" || !threeStarted) return;
    let n = 0;
    window.dispatchEvent(new Event("resize")); // 非表示中に初期化された場合のサイズ補正
    const t = window.setInterval(() => {
      n++;
      if (document.getElementById("labelUpload") && (window as unknown as { THREE?: unknown }).THREE) {
        window.clearInterval(t);
        window.dispatchEvent(new Event("resize"));
        window.setTimeout(applyTo3D, 50);
      } else if (n > 150) window.clearInterval(t);
    }, 80);
    return () => window.clearInterval(t);
  }, [tab, threeStarted, applyTo3D]);

  const Toggle = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", minHeight: 40, background: "none", border: 0, color: "#f4efe4", fontSize: 13, cursor: "pointer" }}
    >
      {label}
      <span style={{ width: 48, height: 28, borderRadius: 14, background: on ? "#2fc16a" : "#555", position: "relative", transition: ".2s" }}>
        <span style={{ position: "absolute", top: 3, left: on ? 23 : 3, width: 22, height: 22, borderRadius: "50%", background: "#fff", transition: ".2s" }} />
      </span>
    </button>
  );

  const tabBtn = (active: boolean): React.CSSProperties => ({
    flex: 1, minHeight: 44, border: 0, borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: "pointer",
    background: active ? GOLD : "transparent", color: active ? "#1a1205" : "#a9a39a",
  });
  const chip = (on: boolean): React.CSSProperties => ({ minHeight: 40, padding: "0 14px", borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: "pointer", border: `1px solid ${on ? GOLD : "#3a3a40"}`, background: on ? "#3a3220" : "#151518", color: on ? GOLD : "#d7d1c6" });
  const toolBtn = (active: boolean): React.CSSProperties => ({
    flex: 1, minHeight: 64, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3,
    background: "none", border: 0, cursor: "pointer", fontWeight: 700, fontSize: 10.5,
    color: active ? GOLD : "#cfc9be", borderTop: active ? `3px solid ${GOLD}` : "3px solid transparent",
  });

  useEffect(() => {
    const measure = () => {
      const h = headRef.current?.offsetHeight ?? 96;
      const c = stickyRef.current?.offsetHeight ?? 280;
      void c;
      setHeaderH(h);
      // シートの上端が、固定表示されている画像の下端より上に出ないように高さを決める
      const imgBottom = stickyRef.current?.getBoundingClientRect().bottom ?? 0;
      const navTop = navRef.current?.getBoundingClientRect().top ?? window.innerHeight - 64;
      const headH = (sheetHeadRef.current?.offsetHeight ?? 56) + (sheetFootRef.current?.offsetHeight ?? 0);
      setSheetMax(Math.max(120, Math.floor(navTop - imgBottom - headH - 2)));
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    if (headRef.current) ro.observe(headRef.current);
    if (stickyRef.current) ro.observe(stickyRef.current);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      ro.disconnect();
    };
  }, [tab, showGuide, sheetOpen, panel, textIdx]);

  // 精密モード・フォント選択中は、ページ全体のピンチ拡大（iOS）を止めてフッターが動かないようにする
  useEffect(() => {
    if (!precise && !fontPicker) return;
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", stop);
    document.addEventListener("gesturechange", stop);
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
    };
  }, [precise, fontPicker]);

  // 注文ダイアログを開いている間は、ダイアログ内以外のスクロール操作を止める（背面が動かないように）
  useEffect(() => {
    if (!orderDlg) return;
    const block = (e: Event) => {
      if (!(e.target as HTMLElement | null)?.closest?.("[data-scroll-ok],.MuiDialog-root")) e.preventDefault();
    };
    document.addEventListener("touchmove", block, { passive: false });
    document.addEventListener("wheel", block, { passive: false });
    return () => {
      document.removeEventListener("touchmove", block);
      document.removeEventListener("wheel", block);
    };
  }, [orderDlg]);

  // 画像編集中（設定シートを開いている間）は、ページをスクロールさせず画像を固定
  useEffect(() => {
    if (!(sheetOpen && tab === "2d")) return;
    // sticky を保つため overflow は触らず、シート内以外のスクロール操作だけを止める
    const block = (e: Event) => {
      if (!(e.target as HTMLElement | null)?.closest?.("[data-scroll-ok]")) e.preventDefault();
    };
    document.addEventListener("touchmove", block, { passive: false });
    document.addEventListener("wheel", block, { passive: false });
    return () => {
      document.removeEventListener("touchmove", block);
      document.removeEventListener("wheel", block);
    };
  }, [sheetOpen, tab]);

  // 編集モード（シートを開いている間）はヘッダーを隠し、プレビューを最上部に固定
  const editing = sheetOpen && tab === "2d";
  useEffect(() => {
    if (!editing) return;
    const id = requestAnimationFrame(() => {
      const a = anchorRef.current;
      if (a) {
        const top = a.getBoundingClientRect().top + window.scrollY;
        if (window.scrollY < top) window.scrollTo({ top });
      }
    });
    return () => cancelAnimationFrame(id);
  }, [editing]);

  // 下の大きなボタン: 今の進み具合に合わせて、次にやることを案内する
  const openPanel = (p: Panel) => { setPanel(p); setSheetOpen(true); };
  // 必須は「写真」だけ。背景除去・背景合成は、先のタブへ進んだら飛ばしてよい（任意）
  const cutDone = !!photoBackup || !!cutCache || skipCut;
  const textDone = !!aiFinal || texts.some((t) => t.text);
  const cur: Panel | null = sheetOpen ? panel : null; // いま開いているタブ
  const cutOk = cutDone || !!aiScene || textDone || (cur !== null && cur !== "upload");
  const sceneOk = !!aiScene || textDone;
  type Act = { label: string; run: () => void; edit?: { label: string; run: () => void } };
  const textStep: Act = infoText.trim()
    ? { label: "AIで作成する", run: () => { void runText(); } }
    : { label: "文字を入力してください", run: () => { openPanel("text"); window.setTimeout(() => document.getElementById("infotext")?.focus(), 80); } };
  const sceneStep: Act = cur === "ai"
    ? { label: "AIで画像生成する", run: () => { void runScene(); } }
    : { label: "背景イメージを選択してください", run: () => openPanel("ai") };
  const nextAction: Act = !photoSrc
    ? { label: "写真を選択してください", run: () => { openPanel("upload"); photoInput.current?.click(); } }
    : textDone
    ? {
        label: "3Dプレビュー",
        run: () => { setSheetOpen(false); void goTo3D(); },
        edit: sheetOpen ? { label: "閉じる", run: () => setSheetOpen(false) } : { label: "編集する", run: () => openPanel("text") },
      }
    : cur === "auto"
    ? { label: "おまかせで作成する", run: () => { void runAuto(); } }
    : cur === "text"
    ? textStep
    : !cutOk
    ? {
        label: "背景除去をしてください",
        run: () => { openPanel("upload"); void aiRemoveBg(); },
        edit: { label: "スキップ", run: () => { setSkipCut(true); openPanel("ai"); } },
      }
    : !sceneOk
    ? sceneStep
    : textStep;

  const openSheet = (p: Panel) => {
    if (sheetOpen && panel === p) setSheetOpen(false);
    else {
      setPanel(p);
      setSheetOpen(true);
    }
  };

  return (
    <>
      <Head>
        <title>AIオリシャンメーカー</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#0d0d0f" />
        <meta name="color-scheme" content="dark" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&family=Noto+Serif+JP:wght@400;700;900&display=swap"
          rel="stylesheet"
        />
        <style>{`input[type=radio]:checked + img,input[type=radio]:checked + .sw{outline:3px solid ${GOLD};outline-offset:2px}@keyframes aiSpin{to{transform:rotate(360deg)}}@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}body *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}input,textarea,select{-webkit-user-select:text;user-select:text}canvas,img{-webkit-user-drag:none;-webkit-touch-callout:none}.cf-range{-webkit-appearance:none;appearance:none;display:block;width:100%;height:18px;margin:12px 0 0;border-radius:9px;background:var(--cf-bg);border:1px solid #ffffff40}.cf-range::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;border-radius:50%;background:#fff;border:3px solid #222;box-shadow:0 0 0 1px #fff8}.cf-range::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#fff;border:3px solid #222}html,body{background:#0d0d0f;margin:0;max-width:100%;overflow-x:clip}html{-webkit-text-size-adjust:100%}input:not([type=radio]):not([type=range]):not([type=file]):not([type=checkbox]),textarea,select{font-size:16px !important}button{-webkit-tap-highlight-color:transparent}`}</style>
      </Head>
      <div onContextMenu={(e) => { if ((e.target as HTMLElement).closest("canvas,img")) e.preventDefault(); }} style={{ minHeight: "100vh", background: "#0d0d0f", color: "#f4efe4", fontFamily: "'Noto Sans JP', sans-serif" }}>
        <div style={{ maxWidth: 560, margin: "0 auto", padding: `0 16px calc(${editing ? "100vh" : "96px"} + env(safe-area-inset-bottom))` }}>
          <div ref={headRef} hidden={editing} style={{ display: editing ? "none" : "block", position: "sticky", top: 0, zIndex: 40, background: "#0d0d0f", margin: "0 -16px", padding: "calc(8px + env(safe-area-inset-top)) 16px 4px", boxShadow: "0 2px 8px rgba(0,0,0,.5)" }}>
                    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
            <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>AIオリシャンメーカー</h1>
            <button
              style={{ ...btnGold, height: 44, minWidth: 110, fontSize: 13 }}
              onClick={() => (tab === "2d" ? goTo3D() : setTab("2d"))}
            >
              {tab === "2d" ? "3Dプレビュー" : "画像編集"}
            </button>
          </header>
          </div>
          <nav aria-label="手順" style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#a9a39a", margin: "10px 0 8px" }}>
            <span>1.素材アップ</span><span aria-hidden>→</span>
            <span style={{ color: "#fff", fontWeight: 700 }}>2. AIデザイン作成</span><span aria-hidden>→</span>
            <span>3. 3Dプレビュー</span>
          </nav>

          {/* ===== 2D ===== */}
          <section style={{ display: tab === "2d" ? "contents" : "none" }}>
            <div ref={anchorRef} aria-hidden style={{ height: 0 }} />
            <div ref={stickyRef} style={{ position: "sticky", top: headerH, zIndex: 20, background: "#0d0d0f", padding: `calc(6px + ${editing ? "env(safe-area-inset-top)" : "0px"}) 0 6px` }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: "#d7d1c6", display: "flex", alignItems: "center", gap: 6 }}>
                  <Icon name="guide" size={18} />ガイド適用
                </span>
                <div role="radiogroup" aria-label="ガイド適用" style={{ display: "flex", background: "#1c1c20", borderRadius: 999, padding: 2 }}>
                  {([[true, "ON"], [false, "OFF"]] as const).map(([v, l]) => (
                    <button key={l} role="radio" aria-checked={showGuide === v} onClick={() => setShowGuide(v)} style={{ minWidth: 64, minHeight: 36, border: 0, borderRadius: 999, fontWeight: 800, fontSize: 13, cursor: "pointer", background: showGuide === v ? (v ? "#2fa86a" : "#55555d") : "transparent", color: showGuide === v ? "#fff" : "#a9a39a" }}>{l}</button>
                  ))}
                </div>
              </div>
              <div style={{ position: "relative" }}>
              <canvas
                ref={labelCanvas}
                role="img"
                aria-label="A4横 297mm×210mm のラベル。元画像の上に推奨サイズガイドを重ねた表示"
                style={{ width: "100%", aspectRatio: `${A4_W}/${A4_H}`, display: "block", borderRadius: 4, touchAction: "pan-y" }}
              />
              <canvas
                ref={guideCanvas}
                aria-hidden="true"
                style={{ position: "absolute", left: 0, right: 0, bottom: 0, width: "100%", aspectRatio: `${A4_W}/${A4_H}`, pointerEvents: "none", borderRadius: 4, display: peek === "upload" || showInfo ? "none" : "block" }}
              />
              {(aiBusy !== "" || aiState === "loading") && (
                <div role="status" aria-live="polite" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, background: "rgba(10,10,12,0.55)", borderRadius: 4, pointerEvents: "auto" }}>
                  <div aria-hidden style={{ width: 44, height: 44, borderRadius: "50%", border: `4px solid ${GOLD}55`, borderTopColor: GOLD, animation: "aiSpin .9s linear infinite" }} />
                  <span style={{ fontSize: 12, fontWeight: 800, color: "#f4efe4", textShadow: "0 1px 4px #000" }}>{aiState === "loading" ? "背景を除去中…" : aiBusy === "text" ? "文字を入れています…" : "AIが合成中…"}</span>
                </div>
              )}
              </div>
            </div>
            <p style={{ margin: "6px 0 0", textAlign: "center", fontSize: 11, color: GOLD, fontWeight: 700 }}>
              全体 A4横 297mm × 210mm ／ 黒枠 横130mm × 縦155mm（必ずこのサイズ）
            </p>
            <p style={{ margin: "2px 0 0", textAlign: "center", fontSize: 11, color: "#a9a39a" }}>
              写真・背景・文字は、すべてAIが自動で作成・配置します（「画像を作成」から、写真→背景→文字の順に進めてください）</p>

            <div
              role="dialog"
              aria-label="設定"
              hidden={!sheetOpen}
              style={{ position: "fixed", left: 0, right: 0, bottom: kb ? kb : "calc(64px + env(safe-area-inset-bottom))", zIndex: 50, display: sheetOpen ? "block" : "none", animation: "sheetUp .22s ease-out" }}
            >
             <div style={{ maxWidth: 560, margin: "0 auto", background: "#18181c", borderRadius: "18px 18px 0 0", border: "1px solid #2f2f36", borderBottom: 0, boxShadow: "0 -8px 24px rgba(0,0,0,.55)", transform: `translateY(${sheetDy}px)`, transition: sheetDragging ? "none" : "transform .2s ease-out" }}>
              <div
                ref={sheetHeadRef}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  sheetStartY.current = e.clientY;
                  setSheetDragging(true);
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (sheetStartY.current !== null) setSheetDy(Math.max(0, e.clientY - sheetStartY.current));
                }}
                onPointerUp={() => {
                  if (sheetStartY.current === null) return;
                  const close = sheetDy > 70;
                  sheetStartY.current = null;
                  setSheetDragging(false);
                  setSheetDy(0);
                  if (close) setSheetOpen(false);
                }}
                onPointerCancel={() => { sheetStartY.current = null; setSheetDragging(false); setSheetDy(0); }}
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 8px 4px 16px", touchAction: "none", cursor: "grab" }}
              >
                <div aria-hidden style={{ position: "absolute", left: "50%", top: 6, width: 40, height: 4, borderRadius: 2, background: "#44444c", transform: "translateX(-50%)" }} />
                <div role="tablist" aria-label="作成メニュー" style={{ flex: 1, display: "flex", gap: 4, marginTop: 8, marginRight: 4 }}>
                  {([["upload", "写真"], ["ai", "背景"], ["text", "文字"], ["auto", "おまかせ"]] as const).map(([p, label]) => (
                    <button key={p} role="tab" aria-selected={panel === p} onClick={() => setPanel(p)} style={{ flex: 1, minHeight: 40, borderRadius: 999, border: `1px solid ${panel === p ? GOLD : "#3a3a40"}`, background: panel === p ? GOLD : "none", color: panel === p ? "#1a1408" : "#d7d1c6", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>{label}</button>
                  ))}
                </div>
                <button aria-label="閉じる" onClick={() => setSheetOpen(false)} style={{ width: 44, height: 44, background: "none", border: 0, color: "#d7d1c6", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="close" /></button>
              </div>
              <div ref={sheetBodyRef} data-scroll-ok style={{ boxSizing: "border-box", maxHeight: kb && vvH ? Math.max(120, Math.min(sheetMax, vvH - 110)) : sheetMax, overflowY: "auto", overscrollBehavior: "contain", padding: `0 16px ${kb ? 40 : 16}px` }}>
              {panel === "upload" && (
                <div>
                  <p style={{ margin: "0 0 8px", fontSize: 12, color: "#a9a39a" }}>デザインに使う写真・ロゴを選びます。位置や大きさはAIが自動で整えます。</p>
                  <button style={{ ...btnGold, width: "100%", height: 48, fontSize: 14 }} onClick={() => photoInput.current?.click()}>
                    {photoSrc ? "写真・ロゴを選び直す" : "写真・ロゴを選択"}
                  </button>
                  {photoSrc && (
                    <>
                      <div role="group" aria-label="写真の表示" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
                        {([
                          { k: "orig", label: "選んだ画像のまま", on: !photoBackup },
                          { k: "cut", label: aiState === "loading" ? "背景除去中…" : "背景を除去した画像", on: !!photoBackup },
                        ] as const).map((o) => (
                          <button
                            key={o.k}
                            type="button"
                            aria-pressed={o.on}
                            disabled={aiState === "loading"}
                            onClick={() => {
                              if (o.k === "orig") setSkipCut(true);
                              if (o.on) return;
                              if (o.k === "orig") {
                                if (!photoBackup) return;
                                setCutCache(photoSrc); setPhotoSrc(photoBackup); setPhotoBackup(null); resetFrom("photo");
                              } else if (cutCache && photoSrc) {
                                setPhotoBackup(photoSrc); setPhotoSrc(cutCache); resetFrom("photo");
                              } else aiRemoveBg();
                            }}
                            style={{ minHeight: 48, borderRadius: 999, border: `1px solid ${GOLD}`, background: o.on ? GOLD : "none", color: o.on ? "#1a1408" : GOLD, fontWeight: 800, fontSize: 13, cursor: "pointer", opacity: aiState === "loading" ? 0.6 : 1 }}
                          >{o.label}</button>
                        ))}
                      </div>
                      <div style={{ fontSize: 11, color: "#a9a39a", marginTop: 6 }}>背景除去はAIで行います（数十秒かかります）。</div>
                      <button onClick={() => { setPhotoSrc(null); setPhotoBackup(null); setCutCache(null); resetFrom("photo"); }} style={{ display: "block", background: "none", border: 0, color: "#a9a39a", fontSize: 12, cursor: "pointer", minHeight: 44 }}>
                        写真を外す
                      </button>
                    </>
                  )}
                </div>
              )}
              {panel === "ai" && (
                <div>
                  <p style={{ margin: "0 0 8px", fontSize: 12, color: "#a9a39a" }}>①の写真と、選んだ背景イメージをAIで合成します。人物は黒枠（ボトル正面）の内側に収まるよう、ガイドの寸法をAIに伝えます。</p>
                  <label htmlFor="prompt" style={{ fontSize: 12, color: "#d7d1c6", fontWeight: 700 }}>プロンプト（自由入力）</label>
                  <input id="prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="例：夜空に打ち上がる花火と金箔が舞う華やかな背景" style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, border: "1px solid #3a3a40", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "#f4efe4", background: "#151518", fontFamily: "inherit" }} />
                  
                  {!(aiScene && sceneRefine) && (
                  <>
                  <div style={{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }}>色味を指定（複数選択可）</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {["ゴールド","ブラック","ピンク","ブルー","パープル","シルバー"].map((c) => <button key={c} aria-pressed={aiColors.includes(c)} onClick={() => setAiColors((a) => toggleIn(a, c, 6))} style={chip(aiColors.includes(c))}>{c}</button>)}
                  </div>
                  <div style={{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }}>雰囲気（2つまで選択可） <span style={{ color: GOLD }}>選択中 ({aiMoods.length}/2)</span></div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {["可愛い","かっこいい","派手","高級感","シンプル","和風","サイバー"].map((c) => <button key={c} aria-pressed={aiMoods.includes(c)} onClick={() => setAiMoods((a) => toggleIn(a, c, 2))} style={chip(aiMoods.includes(c))}>{c}</button>)}
                  </div>
                  <div style={{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }}>背景イメージ</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 8 }}>
                    {TASTES.map((t) => (
                      <button key={t.id} aria-pressed={!refImg && taste === t.id} onClick={() => { setTaste(t.id); setRefImg(null); setBgImage(null); setCandSel(-1); resetFrom("bg"); }} style={{ padding: 0, borderRadius: 8, overflow: "hidden", background: "#151518", color: "#f4efe4", fontSize: 10, fontWeight: 700, cursor: "pointer", border: `2px solid ${!refImg && taste === t.id ? GOLD : "transparent"}` }}>
                        <div style={{ height: 44, background: `linear-gradient(135deg,${t.c[0]},${t.c[1]} 55%,${t.c[2]})` }} />
                        <div style={{ padding: "4px 1px" }}>{t.name}</div>
                      </button>
                    ))}
                    <input ref={refInput} type="file" accept="image/*" onChange={pickRef} hidden />
                    <button aria-pressed={!!refImg} onClick={() => refInput.current?.click()} style={{ padding: 0, borderRadius: 8, overflow: "hidden", background: "#151518", color: "#f4efe4", fontSize: 10, fontWeight: 700, cursor: "pointer", border: `2px solid ${refImg ? GOLD : "#3a3a40"}` }}>
                      <div style={{ height: 44, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, color: GOLD, backgroundImage: refImg ? `url(${refImg.src})` : "none", backgroundSize: "cover", backgroundPosition: "center" }}>{refImg ? "" : "＋"}</div>
                      <div style={{ padding: "4px 1px" }}>画像を選ぶ</div>
                    </button>
                  </div>
                  </>
                  )}
                  {aiScene && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "#1c1c20", borderRadius: 12, padding: 4 }}>
                        {([[false, "最初から作り直す"], [true, "この画像を微調整"]] as const).map(([v, l]) => (
                          <button key={l} aria-pressed={sceneRefine === v} onClick={() => setSceneRefine(v)} style={{ minHeight: 42, borderRadius: 9, border: 0, fontWeight: 800, fontSize: 13, cursor: "pointer", background: sceneRefine === v ? "#3a3220" : "transparent", color: sceneRefine === v ? GOLD : "#d7d1c6" }}>{l}</button>
                        ))}
                      </div>
                      <p style={{ margin: "6px 2px 0", fontSize: 11, color: "#a9a39a" }}>{sceneRefine ? "今の合成画像を元に、プロンプトの内容だけを少し直します（人物・構図は維持）。" : "写真と背景イメージから、新しく合成し直します。"}</p>
                    </div>
                  )}
                  <button onClick={runScene} disabled={aiBusy !== ""} style={{ ...btnGold, width: "100%", height: 50, fontSize: 14, marginTop: 14, opacity: aiBusy !== "" ? 0.6 : 1 }}>{aiBusy === "scene" ? "AIが合成中…（30秒〜1分ほど）" : aiScene ? (sceneRefine ? "この画像を微調整する" : "最初から作り直す") : "AIで写真と背景を合成する"}</button>
                  {aiMsg && <p role="status" style={{ margin: "8px 0 0", padding: "8px 10px", borderRadius: 8, fontSize: 12, lineHeight: 1.6, background: aiMsg.ok ? "#12301d" : "#3a1517", color: aiMsg.ok ? "#9fe0b0" : "#ffb4b4", wordBreak: "break-all" }}>{aiMsg.text}</p>}
                  {aiScene && aiMsg?.ok && <p style={{ margin: "8px 0 0", fontSize: 12, color: "#9fe0b0" }}>✔ 合成できました。気に入らなければ「もう一度」を押してください。<button onClick={clearAi} style={{ background: "none", border: 0, color: "#a9a39a", textDecoration: "underline", cursor: "pointer", fontSize: 12 }}>合成をやめる</button></p>}
                </div>
              )}
              {panel === "text" && (
                <div>
                  <p style={{ margin: "0 0 8px", fontSize: 12, color: "#a9a39a" }}>文字は黒枠（横130×縦155mm）の内側・貼り合わせ／ネックシール／底の外に入るよう、AIに指示します。</p>
                  {!(aiFinal && textRefine) && (
                  <>
                  <label htmlFor="infotext" style={{ fontSize: 12, color: "#d7d1c6", fontWeight: 700 }}>テキスト入力</label>
                  <input id="infotext" value={infoText} onChange={(e) => setInfoText(e.target.value)} placeholder="例：HAPPY Birthday YUKI 2026th0308" style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, border: "1px solid #3a3a40", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "#f4efe4", background: "#151518", fontFamily: "inherit" }} />
                  <div style={{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }}>文字の配置（未選択ならAIにおまかせ。もう一度押すと解除）</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
                    {([["arch", "頭の上にアーチ", "⌒"], ["rise", "右上がり", "↗"], ["vertical", "右側に縦書き", "縦"]] as const).map(([v, l, g]) => (
                      <button key={v} aria-pressed={layout === v} onClick={() => { setLayout(layout === v ? "" : v); resetFrom("text"); }} style={{ minHeight: 64, borderRadius: 10, cursor: "pointer", border: `2px solid ${layout === v ? GOLD : "#3a3a40"}`, background: "#151518", color: layout === v ? GOLD : "#d7d1c6", fontSize: 11, fontWeight: 700, display: "grid", placeItems: "center", gap: 2, padding: 6 }}><span style={{ fontSize: 22 }}>{g}</span>{l}</button>
                    ))}
                  </div>
                  </>
                  )}
                  <label htmlFor="textstyle" style={{ ...{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }, display: "block" }}>文字の雰囲気・プロンプト（自由入力）</label>
                  <input id="textstyle" value={textStyle} onChange={(e) => setTextStyle(e.target.value)} placeholder="空欄＝背景・雰囲気に自動で合わせる（例：キラキラ輝くゴールド3Dの立体文字）" style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, border: "1px solid #3a3a40", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "#f4efe4", background: "#151518", fontFamily: "inherit" }} />
                  {aiFinal && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "#1c1c20", borderRadius: 12, padding: 4 }}>
                        {([[false, "最初から作り直す"], [true, "この画像を微調整"]] as const).map(([v, l]) => (
                          <button key={l} aria-pressed={textRefine === v} onClick={() => setTextRefine(v)} style={{ minHeight: 42, borderRadius: 9, border: 0, fontWeight: 800, fontSize: 13, cursor: "pointer", background: textRefine === v ? "#3a3220" : "transparent", color: textRefine === v ? GOLD : "#d7d1c6" }}>{l}</button>
                        ))}
                      </div>
                      <p style={{ margin: "6px 2px 0", fontSize: 11, color: "#a9a39a" }}>{textRefine ? "今の完成画像を元に、文字の部分だけを直します（人物・背景は維持）。" : "文字を入れる前の画像から、文字を入れ直します。"}</p>
                    </div>
                  )}
                  <button onClick={() => runText()} disabled={aiBusy !== ""} style={{ ...btnGold, width: "100%", height: 50, fontSize: 14, marginTop: 14, opacity: aiBusy !== "" ? 0.6 : 1 }}>{aiBusy === "text" ? "AIが文字を入れています…（30秒〜1分ほど）" : aiFinal ? (textRefine ? "この画像の文字を微調整する" : "最初から作り直す") : "テキストを反映してAI生成"}</button>
                  {aiMsg && <p role="status" style={{ margin: "8px 0 0", padding: "8px 10px", borderRadius: 8, fontSize: 12, lineHeight: 1.6, background: aiMsg.ok ? "#12301d" : "#3a1517", color: aiMsg.ok ? "#9fe0b0" : "#ffb4b4", wordBreak: "break-all" }}>{aiMsg.text}</p>}
                  {aiFinal && <p style={{ margin: "8px 0 0", fontSize: 12, color: "#9fe0b0" }}>✔ 完成しました。<button onClick={() => setAiFinal(null)} style={{ background: "none", border: 0, color: "#a9a39a", textDecoration: "underline", cursor: "pointer", fontSize: 12 }}>文字を入れる前に戻す</button></p>}
                </div>
              )}

              {panel === "auto" && (
                <div>
                  <p style={{ margin: "0 0 8px", fontSize: 12, color: "#a9a39a" }}>写真・色味・雰囲気・文字を決めるだけで、AIが3パターンのデザインを作ります。気に入ったものを選んでください。</p>
                  <label htmlFor="auto-text" style={{ fontSize: 12, color: "#d7d1c6", fontWeight: 700 }}>入れたい文字</label>
                  <input id="auto-text" value={infoText} onChange={(e) => setInfoText(e.target.value)} placeholder="例：HAPPY Birthday YUKI 2026th0308" style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, border: "1px solid #3a3a40", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "#f4efe4", background: "#151518", fontFamily: "inherit" }} />
                  <label htmlFor="auto-prompt" style={{ ...{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }, display: "block" }}>イメージ（自由入力）</label>
                  <input id="auto-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, border: "1px solid #3a3a40", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "#f4efe4", background: "#151518", fontFamily: "inherit" }} />
                  
                  <div style={{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }}>色味を指定（複数選択可）</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {["ゴールド","ブラック","ピンク","ブルー","パープル","シルバー"].map((c) => <button key={c} aria-pressed={aiColors.includes(c)} onClick={() => setAiColors((a) => toggleIn(a, c, 6))} style={chip(aiColors.includes(c))}>{c}</button>)}
                  </div>
                  <div style={{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px", fontWeight: 700 }}>雰囲気（2つまで選択可） <span style={{ color: GOLD }}>選択中 ({aiMoods.length}/2)</span></div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {["可愛い","かっこいい","派手","高級感","シンプル","和風","サイバー"].map((c) => <button key={c} aria-pressed={aiMoods.includes(c)} onClick={() => setAiMoods((a) => toggleIn(a, c, 2))} style={chip(aiMoods.includes(c))}>{c}</button>)}
                  </div>
                  <div style={{ marginTop: 14 }}>
                    <button onClick={runCandidates} disabled={candBusy || aiBusy !== ""} style={{ ...btnGold, width: "100%", height: 50, fontSize: 12.5, marginTop: 0, opacity: candBusy || aiBusy !== "" ? 0.6 : 1 }}>{candBusy ? "作成中…" : "おまかせ作成する（旧）"}</button>
                  </div>
                  {AI_MODELS.map((g) => (
                    <div key={g.provider} style={{ marginTop: 12 }}>
                      <div style={{ fontSize: 12, color: "#d7d1c6", fontWeight: 700, marginBottom: 6 }}>{g.label}</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
                        {g.models.map(([id, name]) => {
                          const busy = !!cmp[id]?.busy;
                          const any = candBusy || aiBusy !== "" || Object.values(cmp).some((c) => c.busy);
                          return (
                            <button key={id} onClick={() => runCompare(g.provider, id)} disabled={any} title={id} style={{ ...btnGold, height: 54, fontSize: 11.5, lineHeight: 1.25, padding: "0 4px", opacity: any ? 0.6 : 1 }}>
                              {busy ? "作成中…" : name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {AI_MODELS.flatMap((g) => g.models.map(([id, name]) => [g.label, id, name] as const)).filter(([, id]) => cmp[id] && (cmp[id].items.length > 0 || cmp[id].error)).map(([label, id, name]) => (
                    <div key={id} style={{ marginTop: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#d7d1c6", marginBottom: 6 }}>{label}：{name}の結果</div>
                      {cmp[id].error && <p role="alert" style={{ margin: 0, fontSize: 12, color: "#ffb4b4", wordBreak: "break-all" }}>{cmp[id].error}</p>}
                      {cmp[id].items.map((it, i) => (
                        <button key={i} onClick={() => pickCompare(it.src)} style={{ display: "block", width: "100%", padding: 0, background: "none", border: 0, cursor: "pointer", color: "inherit", textAlign: "left" }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={it.src} alt={`${name}の結果`} style={{ display: "block", width: "100%", aspectRatio: "3/2", objectFit: "cover", borderRadius: 10, border: "2px solid #3a3a40" }} />
                          <div style={{ fontSize: 11, color: "#a9a39a", marginTop: 4, wordBreak: "break-all" }}>モデル: {it.model || id}　（押すとこの画像にする）</div>
                        </button>
                      ))}
                    </div>
                  ))}
                  {(candBusy || pats.length > 0) && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginTop: 12 }}>
                      {[0, 1, 2].map((i) => {
                        const c = pats[i];
                        return c && c !== "error" ? (
                          <button key={i} onClick={() => pickCandidate(c)} aria-pressed={aiFinal === c} style={{ padding: 0, border: `2px solid ${aiFinal === c ? GOLD : "#3a3a40"}`, borderRadius: 10, overflow: "hidden", background: "#151518", cursor: "pointer", color: "#f4efe4", fontSize: 11, fontWeight: 700 }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={c.src} alt={`パターン${i + 1}`} style={{ display: "block", width: "100%", aspectRatio: "3 / 2", objectFit: "cover" }} />
                            <div style={{ padding: "5px 0" }}>{aiFinal === c ? "✔ 選択中" : `パターン${i + 1}`}</div>
                          </button>
                        ) : (
                          <div key={i} style={{ aspectRatio: "3 / 2", borderRadius: 10, border: "1px dashed #3a3a40", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: c === "error" ? "#e0a0a0" : "#a9a39a", textAlign: "center", padding: 4 }}>{c === "error" ? "作成できませんでした" : "作成中…"}</div>
                        );
                      })}
                    </div>
                  )}
                  {aiMsg && <p role="status" style={{ margin: "8px 0 0", padding: "8px 10px", borderRadius: 8, fontSize: 12, lineHeight: 1.6, background: aiMsg.ok ? "#12301d" : "#3a1517", color: aiMsg.ok ? "#9fe0b0" : "#ffb4b4", wordBreak: "break-all" }}>{aiMsg.text}</p>}
                  {!photo && <p style={{ margin: "8px 0 0", fontSize: 12, color: "#e0a0a0" }}>先に「写真・ロゴ」で写真を選んでください。</p>}
                </div>
              )}
              </div>
             </div>
            </div>

            <input ref={photoInput} type="file" accept="image/*" onChange={onPhoto} hidden />
            <nav
              ref={navRef}
              aria-label="編集メニュー"
              style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 60, background: "#111114", borderTop: "1px solid #2a2a2f", paddingBottom: "env(safe-area-inset-bottom)", display: kb ? "none" : "block" }}
            >
              <div style={{ maxWidth: 560, margin: "0 auto", padding: "8px 16px" }}>
                <div style={{ display: "flex", gap: 8 }}>
                  {nextAction.edit && (
                    <button onClick={nextAction.edit.run} style={{ flex: "0 0 32%", height: 48, borderRadius: 999, border: `1px solid ${GOLD}`, background: "none", color: GOLD, fontWeight: 800, fontSize: 15, cursor: "pointer" }}>{nextAction.edit.label}</button>
                  )}
                  <button aria-expanded={sheetOpen} onClick={nextAction.run} disabled={aiBusy !== "" || aiState === "loading"} style={{ ...btnGold, flex: 1, height: 48, fontSize: 16, opacity: aiBusy !== "" || aiState === "loading" ? 0.6 : 1 }}>
                    {nextAction.label}
                  </button>
                </div>
              </div>
            </nav>
          </section>

          {/* ===== 3D（/bottle-maker と同じ three.js ボトル）===== */}
          <section hidden={tab !== "3d"}>
            {/* 2Dと同じ形式: 上に固定のプレビュー（同じサイズ）、下に固定のボタンとモーダル */}
            <div style={{ position: full3d ? "static" : "sticky", top: headerH, zIndex: 20, background: "#0d0d0f", padding: "6px 0" }}>
              <div id="bottleContainer" style={full3d
                ? { position: "fixed", inset: 0, zIndex: 300, background: sceneBg, overflow: "hidden", touchAction: "none" }
                : { position: "relative", width: "100%", aspectRatio: `${A4_W}/${A4_H}`, borderRadius: 4, overflow: "hidden", background: sceneBg }}>
                <canvas id="bottleCanvas" style={{ width: "100%", height: "100%", display: "block" }} />
                <div id="loadingIndicator" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#ddd", fontSize: 14 }}>
                  {threeError || "読み込み中..."}
                </div>
                <button
                  aria-label={full3d ? "全画面を閉じる" : "全画面で表示"}
                  onClick={() => { setFull3d((v) => !v); window.setTimeout(() => window.dispatchEvent(new Event("resize")), 60); }}
                  style={{ position: "absolute", right: 8, top: full3d ? "calc(8px + env(safe-area-inset-top))" : 8, zIndex: 2, height: 36, padding: "0 12px", borderRadius: 999, border: "1px solid #ffffff55", background: "rgba(0,0,0,.55)", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                >{full3d ? "✕ 閉じる" : "⛶ 全画面"}</button>
              </div>
            </div>
            <p style={{ textAlign: "center", fontSize: 11, color: "#a9a39a", margin: "6px 0 0" }}>ドラッグで回転・ホイール/ピンチで拡大縮小</p>

            <input id="labelUpload" type="file" accept="image/*" hidden />

            {/* ボトルの色（下から出るモーダル。選択肢は閉じていても保持） */}
            <div
              role="dialog"
              aria-label="ボトルの色"
              style={{ position: "fixed", left: 0, right: 0, bottom: "calc(64px + env(safe-area-inset-bottom))", zIndex: 50, display: tab === "3d" && sheet3d && !full3d ? "block" : "none", animation: "sheetUp .22s ease-out" }}
            >
              <div style={{ maxWidth: 560, margin: "0 auto", background: "#18181c", borderRadius: "18px 18px 0 0", border: "1px solid #2f2f36", borderBottom: 0, boxShadow: "0 -8px 24px rgba(0,0,0,.55)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 8px 4px 16px" }}>
                  <b style={{ fontSize: 14, color: GOLD, marginTop: 6 }}>ボトルの色</b>
                  <button aria-label="閉じる" onClick={() => setSheet3d(false)} style={{ width: 44, height: 44, background: "none", border: 0, color: "#d7d1c6", fontSize: 20, cursor: "pointer" }}>✕</button>
                </div>
                <div data-scroll-ok style={{ boxSizing: "border-box", maxHeight: 300, overflowY: "auto", overscrollBehavior: "contain", padding: "0 16px 16px" }}>
                  <div style={{ fontSize: 12, color: "#d7d1c6", marginBottom: 6 }}>キャップシールの色</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {CAPS.map((c) => (
                      <label key={c} style={{ cursor: "pointer" }}>
                        <input type="radio" name="cap-color" id={`cap-${c}`} value={`cap-${c}`} defaultChecked={c === "silver"} style={{ position: "absolute", opacity: 0 }} />
                        <span className="sw" role="img" aria-label={`cap-${c}`} style={{ display: "block", width: 44, height: 44, borderRadius: "50%", background: toneBg(CAP_TONE[c]), boxShadow: "inset 0 0 0 1px rgba(255,255,255,.18)" }} />
                      </label>
                    ))}
                  </div>
                  <div style={{ fontSize: 12, color: "#d7d1c6", margin: "12px 0 6px" }}>ラベルの地色</div>
                  <div style={{ display: "flex", gap: 8 }}>
                    {LABELS.map((l) => (
                      <label key={l.value} style={{ cursor: "pointer" }}>
                        <input type="radio" name="label-color" id={l.value} value={l.value} defaultChecked={l.value === "label-black"} style={{ position: "absolute", opacity: 0 }} />
                        <span className="sw" role="img" aria-label={l.value} style={{ display: "block", width: 44, height: 44, borderRadius: "50%", background: toneBg(LABEL_TONE[l.value]), boxShadow: "inset 0 0 0 1px rgba(255,255,255,.18)" }} />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 下の固定ボタン */}
            {tab === "3d" && !full3d && (
              <nav aria-label="3Dメニュー" style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 60, background: "#111114", borderTop: "1px solid #2a2a2f", paddingBottom: "env(safe-area-inset-bottom)" }}>
                <div style={{ maxWidth: 560, margin: "0 auto", padding: "8px 16px", display: "flex", gap: 8 }}>
                  <button onClick={() => setSheet3d((v) => !v)} aria-expanded={sheet3d} style={{ flex: "0 0 30%", height: 48, borderRadius: 999, border: `1px solid ${GOLD}`, background: sheet3d ? GOLD : "none", color: sheet3d ? "#1a1408" : GOLD, fontWeight: 800, fontSize: 14, cursor: "pointer" }}>ボトルの色</button>
                  <button onClick={() => { setSheet3d(false); setTab("2d"); }} style={{ flex: "0 0 28%", height: 48, borderRadius: 999, border: `1px solid ${GOLD}`, background: "none", color: GOLD, fontWeight: 800, fontSize: 14, cursor: "pointer" }}>編集する</button>
                  <button id="saveBtn" onClick={() => { setSheet3d(false); setOrderImages(makeOrderImages()); setOrderDlg(true); }} style={{ ...btnGold, flex: 1, height: 48, fontSize: 15 }}>注文する</button>
                </div>
              </nav>
            )}
          </section>


        </div>
        {orderDlg && (
          <div data-scroll-ok style={{ position: "fixed", inset: 0, zIndex: 120, background: "#0d0d0f", color: "#f4efe4", overflowY: "auto", overscrollBehavior: "contain", fontFamily: "'Noto Sans JP', sans-serif" }}>
            <div style={{ position: "sticky", top: 0, zIndex: 2, display: "flex", alignItems: "center", gap: 8, padding: "calc(10px + env(safe-area-inset-top)) 14px 10px", background: "#111114", borderBottom: "1px solid #2a2a2f" }}>
              <b style={{ flex: 1, fontSize: 15, color: GOLD }}>{orderMode === "order" ? "ご注文内容の入力" : orderMode === "consult" ? "お見積り・ご相談" : "ご注文について"}</b>
              <button onClick={() => (orderMode && consultState.no === null ? setOrderMode("") : setOrderDlg(false))} aria-label="戻る" style={{ height: 36, padding: "0 14px", borderRadius: 999, border: `1px solid ${GOLD}`, background: "none", color: GOLD, fontWeight: 700, cursor: "pointer" }}>{orderMode && consultState.no === null ? "戻る" : "閉じる"}</button>
            </div>
            {orderMode === "" && (
              <div style={{ maxWidth: 560, margin: "0 auto", padding: "24px 16px", display: "grid", gap: 14 }}>
                <p style={{ margin: 0, fontSize: 13, color: "#d7d1c6", lineHeight: 1.7 }}>作成したデザインでご依頼いただけます。ご希望に近いほうをお選びください。</p>
                <button onClick={() => setOrderMode("order")} style={{ textAlign: "left", padding: "18px 16px", borderRadius: 14, border: `2px solid ${GOLD}`, background: "#18181c", color: "#f4efe4", cursor: "pointer" }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: GOLD }}>注文内容が決まっている</div>
                  <div style={{ fontSize: 12, color: "#d7d1c6", marginTop: 4 }}>ボトル・本数・オプションを選んで、そのままご注文</div>
                </button>
                <button onClick={() => setOrderMode("consult")} style={{ textAlign: "left", padding: "18px 16px", borderRadius: 14, border: "2px solid #3a3a40", background: "#18181c", color: "#f4efe4", cursor: "pointer" }}>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>見積もり・相談がしたい</div>
                  <div style={{ fontSize: 12, color: "#d7d1c6", marginTop: 4 }}>デザインを送って、担当者から見積もり・ご提案をもらう</div>
                </button>
              </div>
            )}
            {orderMode === "order" && orderImages.length > 0 && (
              <div style={{ maxWidth: 560, margin: "0 auto", padding: "16px 16px 0" }}>
                <div style={{ fontSize: 12, color: "#d7d1c6", marginBottom: 6 }}>ご依頼のデザイン</div>
                <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
                  {orderImages.map((d) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={d.label} src={d.src} alt={d.label} style={{ width: "100%", maxWidth: 360, borderRadius: 8, border: "1px solid #2f2f36" }} />
                  ))}
                </div>
              </div>
            )}
            {orderMode === "order" && (
              <EstimateOrder
                embedded
                night
                designImages={orderImages}
                onClose={() => setOrderDlg(false)}
                submitOrder={(p) => registerDesign({ customerName: p.orderer, tel: p.tel, postalCode: p.postalCode, address: p.address, note: p.note, items: p.items, amount: p.amount, quantity: p.items.reduce((n, i) => n + Number(i.quantity || 0), 0) })}
              />
            )}
            {orderMode === "consult" && (
              <div style={{ maxWidth: 560, margin: "0 auto", padding: "20px 16px 40px" }}>
                {consultState.no !== null ? (
                  <div style={{ textAlign: "center", padding: "48px 0" }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: GOLD }}>ご相談を受け付けました</div>
                    <p style={{ fontSize: 13, color: "#d7d1c6", lineHeight: 1.8 }}>{consultState.no ? <>受付番号: <b>{consultState.no}</b><br /></> : null}担当者より、見積もり・ご提案のご連絡をいたします。</p>
                    <button onClick={() => setOrderDlg(false)} style={{ ...btnGold, height: 48, padding: "0 32px", fontSize: 15 }}>閉じる</button>
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 14 }}>
                    {orderImages.length > 0 && (
                      <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
                        {orderImages.map((d) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={d.label} src={d.src} alt={d.label} style={{ width: 180, borderRadius: 8, border: "1px solid #2f2f36" }} />
                        ))}
                      </div>
                    )}
                    {([["name", "お名前・店名 *", "text"], ["tel", "電話番号 *", "tel"]] as const).map(([k, l, t]) => (
                      <label key={k} style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: "#d7d1c6" }}>{l}
                        <input type={t} value={consult[k]} onChange={(e) => setConsult((c) => ({ ...c, [k]: e.target.value }))} style={{ height: 46, borderRadius: 10, border: "1px solid #3a3a40", background: "#18181c", color: "#f4efe4", padding: "0 12px", fontSize: 16 }} />
                      </label>
                    ))}
                    <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: "#d7d1c6" }}>ご相談内容（本数・納期・ご要望など）
                      <textarea value={consult.note} onChange={(e) => setConsult((c) => ({ ...c, note: e.target.value }))} rows={5} style={{ borderRadius: 10, border: "1px solid #3a3a40", background: "#18181c", color: "#f4efe4", padding: 12, fontSize: 16, resize: "vertical" }} />
                    </label>
                    {consultState.err && <div role="alert" style={{ color: "#ff8a8a", fontSize: 13 }}>{consultState.err}</div>}
                    <button
                      disabled={consultState.busy}
                      onClick={async () => {
                        if (!consult.name.trim()) return setConsultState({ busy: false, err: "お名前・店名を入力してください", no: null });
                        if (!consult.tel.trim()) return setConsultState({ busy: false, err: "電話番号を入力してください", no: null });
                        setConsultState({ busy: true, err: "", no: null });
                        const r = await registerDesign({ customerName: consult.name, tel: consult.tel, note: `【見積・相談】${consult.note ? "\n" + consult.note : ""}`, consult: true, quantity: 1 });
                        setConsultState(r.ok ? { busy: false, err: "", no: r.no ?? "" } : { busy: false, err: r.error ?? "送信できませんでした", no: null });
                      }}
                      style={{ ...btnGold, height: 52, fontSize: 16, opacity: consultState.busy ? 0.6 : 1 }}
                    >{consultState.busy ? "送信中…" : "見積もり・相談を送る"}</button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {toast && (
          <div role="status" style={{ position: "fixed", left: 16, right: 16, top: "calc(env(safe-area-inset-top) + 12px)", maxWidth: 520, margin: "0 auto", background: toastOk ? "#2fc16a" : "#d93a3a", color: toastOk ? "#07210f" : "#fff", fontWeight: 700, fontSize: 13, padding: "12px 16px", borderRadius: 10, zIndex: 200, textAlign: "center" }}>{toast}</div>
        )}
      </div>
    </>
  );
}
