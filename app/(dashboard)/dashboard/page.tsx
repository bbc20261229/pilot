import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Boxes, ChartNoAxesCombined } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatKrw, formatQuantity, getCurrentMonth } from "@/lib/format";
import type { Database } from "@/types/database";

type Transaction = Database["public"]["Tables"]["transactions"]["Row"];

const movementIsPositive = (type: string) => type === "stocking" || type === "breeding";

export default async function DashboardPage() {
  const month = getCurrentMonth();
  const [year, monthNumber] = month.split("-").map(Number);
  const startDate = `${month}-01`;
  const endDate = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("로그인이 필요합니다.");
  }

  const [monthlyResult, recentResult, livestockResult, partnersResult] = await Promise.all([
    supabase
      .from("transactions")
      .select("id, transaction_type, amount, vat_amount")
      .eq("user_id", user.id)
      .gte("transaction_date", startDate)
      .lt("transaction_date", endDate),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("livestock_inventory")
      .select("species, change_type, head_count")
      .eq("user_id", user.id),
    supabase.from("partners").select("id, name").eq("user_id", user.id)
  ]);

  if (monthlyResult.error) {
    throw new Error(`이번 달 장부 요약을 불러오지 못했습니다: ${monthlyResult.error.message}`);
  }
  if (recentResult.error) {
    throw new Error(`최근 장부 내역을 불러오지 못했습니다: ${recentResult.error.message}`);
  }
  if (livestockResult.error) {
    throw new Error(`가축 재고를 불러오지 못했습니다: ${livestockResult.error.message}`);
  }
  if (partnersResult.error) {
    throw new Error(`거래처를 불러오지 못했습니다: ${partnersResult.error.message}`);
  }

  const sales = monthlyResult.data
    .filter((item) => item.transaction_type === "sale")
    .reduce((sum, item) => sum + Number(item.amount) + Number(item.vat_amount), 0);
  const purchases = monthlyResult.data
    .filter((item) => item.transaction_type === "purchase")
    .reduce((sum, item) => sum + Number(item.amount) + Number(item.vat_amount), 0);
  const livestockBySpecies = new Map<string, number>();
  for (const movement of livestockResult.data) {
    const sign = movementIsPositive(movement.change_type) ? 1 : -1;
    livestockBySpecies.set(
      movement.species,
      (livestockBySpecies.get(movement.species) ?? 0) + sign * movement.head_count
    );
  }
  const totalHeads = [...livestockBySpecies.values()].reduce((sum, count) => sum + count, 0);
  const partnerNames = new Map(partnersResult.data.map((item) => [item.id, item.name]));

  const summary = [
    { label: "이번 달 매출", value: formatKrw(sales), icon: ArrowUpRight, color: "text-brand-700" },
    { label: "이번 달 매입", value: formatKrw(purchases), icon: ArrowDownLeft, color: "text-orange-700" },
    { label: "현재 가축 두수", value: `${formatQuantity(totalHeads)}두`, icon: Boxes, color: "text-blue-700" }
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-700">{year}년 {monthNumber}월</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">오늘의 사업 현황</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/ledger" className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-900 sm:flex-none">
            <ChartNoAxesCombined size={17} /> 장부 등록
          </Link>
          <Link href="/inventory" className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-stone-50 sm:flex-none">
            <Boxes size={17} /> 재고 관리
          </Link>
        </div>
      </div>

      <section className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {summary.map(({ label, value, icon: Icon, color }) => (
          <article key={label} className="rounded-xl border border-stone-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-stone-500">{label}</p>
              <Icon size={19} className={color} />
            </div>
            <p className="mt-4 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </section>

      <section className="mt-6 rounded-xl border border-stone-200 bg-white p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">최근 장부 내역</h2>
          <Link href="/ledger" className="text-sm font-semibold text-brand-700 hover:underline">장부 전체 보기</Link>
        </div>
        {recentResult.data.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-stone-300 px-4 py-12 text-center text-sm text-stone-500">
            아직 등록된 내역이 없습니다. 장부에서 첫 거래를 추가해 보세요.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-stone-100">
            {(recentResult.data as Transaction[]).map((item) => (
              <Link key={item.id} href="/ledger" className="flex min-h-16 items-center justify-between gap-3 py-3 hover:bg-stone-50">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${item.transaction_type === "sale" ? "bg-brand-50 text-brand-700" : "bg-orange-50 text-orange-700"}`}>
                    {item.transaction_type === "sale" ? "매출" : "매입"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.item_name}</p>
                    <p className="mt-0.5 truncate text-xs text-stone-500">
                      {item.transaction_date} · {item.partner_id ? partnerNames.get(item.partner_id) ?? "거래처" : "거래처 없음"}
                    </p>
                  </div>
                </div>
                <p className="shrink-0 text-sm font-bold">
                  {formatKrw(Number(item.amount) + Number(item.vat_amount))}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
      <p className="mt-3 text-right text-xs text-stone-400">이번 달 예상 순이익 {formatKrw(sales - purchases)}</p>
    </div>
  );
}
