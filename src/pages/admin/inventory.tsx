import AdminLayout from "../../components/admin/AdminLayout";
import InventoryDemo from "../../components/admin/InventoryDemo";
import InventoryLive from "../../components/admin/InventoryLive";
import { useFeatures } from "../../lib/useFeatures";

/** 在庫管理: パラメータ管理の「機能の表示設定」で、有効（本番）/ デモ表示 / 表示しない を切り替え */
export default function InventoryPage() {
  const { features, loaded } = useFeatures();
  if (!loaded) return <AdminLayout title="在庫管理" crumb="在庫管理"><p style={{ color: "#77878f" }}>読み込み中…</p></AdminLayout>;
  if (features.inventory === "off") return <AdminLayout title="在庫管理" crumb="在庫管理"><p>この機能は、現在表示しない設定になっています（パラメータ管理 → 機能の表示設定）。</p></AdminLayout>;
  return features.inventory === "on" ? <InventoryLive /> : <InventoryDemo />;
}
