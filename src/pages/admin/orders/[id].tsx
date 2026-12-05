import Link from "next/link";
import { useRouter } from "next/router";
import AdminLayout from "../../../components/admin/AdminLayout";
import OrderDetailBody from "../../../components/admin/OrderDetailBody";

export default function OrderDetail() {
  const router = useRouter();
  const id = Number(router.query.id);
  return (
    <AdminLayout title="注文詳細" crumb="注文管理表 / 詳細" actions={<Link href="/admin/orders" className="adm-btn">一覧へ戻る</Link>}>
      {Number.isFinite(id) && <OrderDetailBody id={id} onDeleted={() => void router.replace("/admin/orders")} />}
    </AdminLayout>
  );
}
