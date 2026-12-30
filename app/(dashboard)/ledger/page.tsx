import { LedgerManager } from "@/components/ledger-manager";
import { createClient } from "@/lib/supabase/server";
import { getCurrentMonth, isMonth } from "@/lib/format";

export default async function LedgerPage({
  searchParams
}: {
  searchParams: { month?: string };
}) {
  const month = isMonth(searchParams.month) ? searchParams.month : getCurrentMonth();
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

  const [transactionsResult, partnersResult, profileResult] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user.id)
      .gte("transaction_date", startDate)
      .lt("transaction_date", endDate)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("partners").select("*").eq("user_id", user.id).order("name"),
    supabase.from("profiles").select("business_name").eq("user_id", user.id).maybeSingle()
  ]);

  if (transactionsResult.error) {
    throw new Error(`장부 내역을 불러오지 못했습니다: ${transactionsResult.error.message}`);
  }
  if (partnersResult.error) {
    throw new Error(`거래처를 불러오지 못했습니다: ${partnersResult.error.message}`);
  }
  if (profileResult.error) {
    throw new Error(`사업장 정보를 불러오지 못했습니다: ${profileResult.error.message}`);
  }

  return (
    <>
      <form action="/ledger" method="get" className="mx-auto mb-5 flex max-w-6xl items-end gap-3">
        <label className="max-w-48 flex-1 text-sm font-medium">
          조회 월
          <input
            type="month"
            name="month"
            defaultValue={month}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 outline-none focus:border-brand-600"
          />
        </label>
        <button className="min-h-11 rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold hover:bg-stone-50">
          조회
        </button>
      </form>
      <LedgerManager
        transactions={transactionsResult.data}
        partners={partnersResult.data}
        month={month}
        businessName={profileResult.data?.business_name || "사업장"}
      />
    </>
  );
}
