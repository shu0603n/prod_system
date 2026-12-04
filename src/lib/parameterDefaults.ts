/** prod_crm のパラメータ初期値（同一内容） */
export const PARAM_CATEGORIES = [
  { key: "bottle_type", label: "ボトル種類" },
  { key: "cap_label", label: "キャップシール" },
  { key: "neck_label", label: "ネックシール" },
  { key: "print_method", label: "印刷方式" },
  { key: "shipping_method", label: "配送方法" },
  { key: "payment_method", label: "支払い方法" },
  { key: "printer", label: "プリンター" },
  { key: "media", label: "媒体" },
] as const;

export const PARAM_DEFAULTS: Record<string, string[]> = {
  "cap_label": [
    "なし",
    "金",
    "銀",
    "黒",
    "白",
    "パスピン",
    "パクブル",
    "ピンク",
    "赤",
    "紫",
    "青",
    "緑",
    "黄",
    "オレンジ",
    "パステル紫",
    "ブロンズ",
    "ショッキングピンク"
  ],
  "neck_label": [
    "デフォ",
    "金",
    "銀",
    "ロゼ",
    "ネックリボン"
  ],
  "print_method": [
    "彫刻",
    "ラベル"
  ],
  "bottle_type": [
    "バーロワマンゴー",
    "バーロワレモン",
    "バーロワストロベリー",
    "バーロワピーチ",
    "バーロワグリーンアップル",
    "バーロワライチ",
    "リステルピーチ",
    "リステルライチ",
    "リステルパイン",
    "リステルラズベリー",
    "リステルマスカット",
    "リステル青リンゴ",
    "金箔マンズゴールド",
    "プロヴェットブリュット",
    "プロヴェットロゼ",
    "モマンドールドライ",
    "モマンドールアイス",
    "モマンドールロゼ",
    "モーヴレッドグレープ",
    "モーヴアップル",
    "モーヴホワイトグレープ",
    "ドゥックドモンターニュ",
    "デリカロゼ"
  ],
  "shipping_method": [
    "佐川",
    "自社"
  ],
  "payment_method": [
    "振込",
    "代引",
    "自社",
    "月請求"
  ],
  "printer": [
    "武藤",
    "沖"
  ],
  "media": [
    "LINE",
    "Instagram",
    "個人",
    "HP"
  ]
};
