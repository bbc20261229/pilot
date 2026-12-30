import { InventoryManager } from "@/components/inventory-manager";
import { createClient } from "@/lib/supabase/server";

export default async function InventoryPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("로그인이 필요합니다.");
  }

  const [livestockResult, suppliesResult] = await Promise.all([
    supabase
      .from("livestock_inventory")
      .select("*")
      .eq("user_id", user.id)
      .order("change_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("supply_inventory")
      .select("*")
      .eq("user_id", user.id)
      .order("movement_date", { ascending: false })
      .order("created_at", { ascending: false })
  ]);

  if (livestockResult.error) {
    throw new Error(`가축 변동 이력을 불러오지 못했습니다: ${livestockResult.error.message}`);
  }
  if (suppliesResult.error) {
    throw new Error(`자재 재고 이력을 불러오지 못했습니다: ${suppliesResult.error.message}`);
  }

  return (
    <InventoryManager
      livestockMovements={livestockResult.data}
      supplyMovements={suppliesResult.data}
    />
  );
}
