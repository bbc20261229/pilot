import { ArrowDownLeft, ArrowUpRight, Boxes, Plus, ScanLine } from "lucide-react";

const summary = [
  { label: "이번 달 매출", value: "₩ 0", icon: ArrowUpRight, color: "text-brand-700" },
  { label: "이번 달 매입", value: "₩ 0", icon: ArrowDownLeft, color: "text-orange-700" },
  { label: "등록된 재고", value: "0건", icon: Boxes, color: "text-blue-700" }
];

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-700">2026년 12월</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">오늘의 사업 현황</h1>
        </div>
        <div className="flex gap-2">
          <button className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold sm:flex-none">
            <ScanLine size={17} /> 영수증 촬영
          </button>
          <button className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white sm:flex-none">
            <Plus size={17} /> 내역 추가
          </button>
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

      <section className="mt-6 rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">최근 장부 내역</h2>
          <span className="text-xs text-stone-400">아직 등록된 내역이 없습니다</span>
        </div>
        <div className="mt-6 rounded-lg border border-dashed border-stone-300 px-4 py-12 text-center text-sm text-stone-500">
          장부 내역을 등록하면 이곳에서 확인할 수 있습니다.
        </div>
      </section>
    </div>
  );
}
