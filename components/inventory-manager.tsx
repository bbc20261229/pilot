"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, Plus } from "lucide-react";
import {
  addLivestockMovement,
  addSupplyMovement,
  type MutationResult
} from "@/app/(dashboard)/data-actions";
import { formatQuantity } from "@/lib/format";
import type {
  Database,
  LivestockChangeType
} from "@/types/database";

type LivestockMovement = Database["public"]["Tables"]["livestock_inventory"]["Row"];
type SupplyMovement = Database["public"]["Tables"]["supply_inventory"]["Row"];
type Tab = "livestock" | "supplies";

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const inputClass =
  "mt-1.5 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100";
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60";
const changeLabels: Record<LivestockChangeType, string> = {
  stocking: "입식",
  breeding: "출산",
  shipment: "출하",
  mortality: "폐사"
};

export function InventoryManager({
  livestockMovements,
  supplyMovements
}: {
  livestockMovements: LivestockMovement[];
  supplyMovements: SupplyMovement[];
}) {
  const [tab, setTab] = useState<Tab>("livestock");

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <p className="text-sm font-medium text-brand-700">축산 운영</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">재고 관리</h1>
      </div>
      <div className="mt-6 grid grid-cols-2 rounded-xl bg-stone-100 p-1" role="tablist" aria-label="재고 종류">
        <button
          role="tab"
          aria-selected={tab === "livestock"}
          onClick={() => setTab("livestock")}
          className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${
            tab === "livestock" ? "bg-white text-brand-700 shadow-sm" : "text-stone-600"
          }`}
        >
          가축 두수 관리
        </button>
        <button
          role="tab"
          aria-selected={tab === "supplies"}
          onClick={() => setTab("supplies")}
          className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${
            tab === "supplies" ? "bg-white text-brand-700 shadow-sm" : "text-stone-600"
          }`}
        >
          사료·약품 재고
        </button>
      </div>
      {tab === "livestock" ? (
        <LivestockPanel movements={livestockMovements} />
      ) : (
        <SupplyPanel movements={supplyMovements} />
      )}
    </div>
  );
}

function LivestockPanel({ movements }: { movements: LivestockMovement[] }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const totals = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const movement of movements) {
      const sign = movement.change_type === "stocking" || movement.change_type === "breeding" ? 1 : -1;
      grouped.set(movement.species, (grouped.get(movement.species) ?? 0) + sign * movement.head_count);
    }
    return [...grouped.entries()].filter(([, count]) => count !== 0).sort(([a], [b]) => a.localeCompare(b));
  }, [movements]);
  const totalHeads = totals.reduce((sum, [, count]) => sum + count, 0);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    startTransition(async () => {
      const result = await addLivestockMovement({
        changeDate: String(data.get("change_date") ?? ""),
        species: String(data.get("species") ?? ""),
        changeType: String(data.get("change_type") ?? "stocking") as LivestockChangeType,
        headCount: Number(data.get("head_count")),
        unitPrice: data.get("unit_price") ? Number(data.get("unit_price")) : undefined,
        notes: String(data.get("notes") ?? "")
      });
      finishMutation(result, () => {
        form.reset();
        setShowForm(false);
        router.refresh();
      }, setError);
    });
  }

  return (
    <section className="mt-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">현재 사육 두수</h2>
          <p className="mt-1 text-sm text-stone-500">입식·출산은 더하고 출하·폐사는 차감해 집계합니다.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className={`${buttonClass} bg-brand-700 text-white hover:bg-brand-900`}>
          <Plus size={18} /> 변동 등록
        </button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-xl border border-brand-100 bg-brand-50 p-5">
          <p className="text-sm text-brand-700">전체 사육 두수</p>
          <p className="mt-2 text-3xl font-bold text-brand-900">{formatQuantity(totalHeads)} <span className="text-base">두</span></p>
        </article>
        {totals.map(([species, count]) => (
          <article key={species} className="rounded-xl border border-stone-200 bg-white p-5">
            <p className="text-sm text-stone-500">{species}</p>
            <p className="mt-2 text-2xl font-bold">{formatQuantity(count)} <span className="text-base font-medium">두</span></p>
          </article>
        ))}
        {totals.length === 0 && (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white p-5 text-sm text-stone-500 sm:col-span-1">
            아직 등록된 가축 변동이 없습니다.
          </p>
        )}
      </div>

      {showForm && (
        <form onSubmit={submit} className="mt-5 grid gap-4 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          <label className="text-sm font-medium">
            날짜
            <input name="change_date" type="date" required defaultValue={today()} className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            축종
            <input name="species" list="livestock-species" required maxLength={80} placeholder="예: 한우" className={inputClass} />
            <datalist id="livestock-species">
              <option value="한우" /><option value="육우" /><option value="젖소" /><option value="양돈" /><option value="산란계" /><option value="육계" />
            </datalist>
          </label>
          <label className="text-sm font-medium">
            변동 유형
            <select name="change_type" className={inputClass}>
              <option value="stocking">입식 (+)</option>
              <option value="breeding">출산 (+)</option>
              <option value="shipment">출하 (-)</option>
              <option value="mortality">폐사 (-)</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            두수
            <input name="head_count" type="number" min="1" step="1" required className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            단가 (원, 선택)
            <input name="unit_price" type="number" min="0" step="1" className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            비고
            <input name="notes" maxLength={500} className={inputClass} />
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 lg:col-span-3">{error}</p>}
          <div className="flex gap-3 sm:col-span-2 lg:col-span-3">
            <button type="button" onClick={() => setShowForm(false)} className={`${buttonClass} flex-1 border border-stone-300 text-stone-700`}>
              취소
            </button>
            <button disabled={pending} className={`${buttonClass} flex-1 bg-brand-700 text-white`}>
              {pending ? "저장 중..." : "변동 저장"}
            </button>
          </div>
        </form>
      )}

      <section className="mt-6 rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
        <h2 className="font-bold">가축 변동 이력</h2>
        {movements.length === 0 ? (
          <EmptyHistory message="가축 변동 이력이 없습니다." />
        ) : (
          <div className="mt-4 space-y-3 md:hidden">
            {movements.map((item) => (
              <article key={item.id} className="rounded-lg border border-stone-200 p-4">
                <div className="flex items-center justify-between">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isPositiveLivestock(item.change_type) ? "bg-brand-50 text-brand-700" : "bg-orange-50 text-orange-700"}`}>
                    {changeLabels[item.change_type]}
                  </span>
                  <time className="text-xs text-stone-500">{item.change_date}</time>
                </div>
                <p className="mt-2 font-semibold">{item.species} · {formatQuantity(item.head_count)}두</p>
                <p className="mt-1 text-xs text-stone-500">
                  단가 {item.unit_price === null ? "-" : `${formatQuantity(Number(item.unit_price))}원`}
                  {item.notes ? ` · ${item.notes}` : ""}
                </p>
              </article>
            ))}
          </div>
        )}
        {movements.length > 0 && (
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead><tr className="border-b border-stone-200 text-xs text-stone-500">
                <th className="px-3 py-3 font-medium">날짜</th><th className="px-3 py-3 font-medium">축종</th><th className="px-3 py-3 font-medium">유형</th><th className="px-3 py-3 text-right font-medium">두수</th><th className="px-3 py-3 text-right font-medium">단가</th><th className="px-3 py-3 font-medium">비고</th>
              </tr></thead>
              <tbody>{movements.map((item) => (
                <tr key={item.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-3 py-3">{item.change_date}</td><td className="px-3 py-3 font-medium">{item.species}</td>
                  <td className={`px-3 py-3 ${isPositiveLivestock(item.change_type) ? "text-brand-700" : "text-orange-700"}`}>{changeLabels[item.change_type]}</td>
                  <td className="px-3 py-3 text-right">{formatQuantity(item.head_count)}두</td>
                  <td className="px-3 py-3 text-right">{item.unit_price === null ? "-" : `${formatQuantity(Number(item.unit_price))}원`}</td>
                  <td className="px-3 py-3 text-stone-500">{item.notes || "-"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

function SupplyPanel({ movements }: { movements: SupplyMovement[] }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const stock = useMemo(() => {
    const grouped = new Map<string, {
      itemName: string;
      unit: string;
      quantity: number;
      lowStockThreshold: number;
    }>();
    for (const movement of movements) {
      const key = movement.item_name.trim().toLocaleLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.quantity += Number(movement.quantity_change);
      } else {
        grouped.set(key, {
          itemName: movement.item_name,
          unit: movement.unit,
          quantity: Number(movement.quantity_change),
          lowStockThreshold: Number(movement.low_stock_threshold)
        });
      }
    }
    return [...grouped.values()].sort((a, b) => a.itemName.localeCompare(b.itemName));
  }, [movements]);
  const lowStockItems = stock.filter((item) => item.quantity <= item.lowStockThreshold);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    startTransition(async () => {
      const result = await addSupplyMovement({
        movementDate: String(data.get("movement_date") ?? ""),
        itemName: String(data.get("item_name") ?? ""),
        unit: String(data.get("unit") ?? ""),
        direction: String(data.get("direction") ?? "in") as "in" | "out",
        quantity: Number(data.get("quantity")),
        lowStockThreshold: Number(data.get("low_stock_threshold")),
        reason: String(data.get("reason") ?? "")
      });
      finishMutation(result, () => {
        form.reset();
        setShowForm(false);
        router.refresh();
      }, setError);
    });
  }

  return (
    <section className="mt-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">사료·약품 현재 재고</h2>
          <p className="mt-1 text-sm text-stone-500">품목별 부족 알림 기준을 설정해 재고를 관리하세요.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className={`${buttonClass} bg-brand-700 text-white hover:bg-brand-900`}>
          <Plus size={18} /> 입출고 등록
        </button>
      </div>
      {lowStockItems.length > 0 && (
        <div role="status" className="mt-4 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          부족 재고 {lowStockItems.length}개 품목: {lowStockItems.map((item) => item.itemName).join(", ")}
        </div>
      )}
      {stock.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-10 text-center text-sm text-stone-500">
          아직 등록된 사료·약품 재고가 없습니다.
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stock.map((item) => {
            const isLow = item.quantity <= item.lowStockThreshold;
            return (
              <article key={item.itemName} className={`rounded-xl border bg-white p-5 ${isLow ? "border-orange-300 ring-1 ring-orange-100" : "border-stone-200"}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{item.itemName}</h3>
                  {isLow && <span className="rounded-full bg-orange-100 px-2 py-1 text-[11px] font-semibold text-orange-800">부족</span>}
                </div>
                <p className={`mt-3 text-2xl font-bold ${isLow ? "text-orange-800" : "text-stone-900"}`}>
                  {formatQuantity(item.quantity)} <span className="text-sm font-medium">{item.unit}</span>
                </p>
                <p className="mt-2 text-xs text-stone-500">부족 알림 기준 {formatQuantity(item.lowStockThreshold)} {item.unit}</p>
              </article>
            );
          })}
        </div>
      )}

      {showForm && (
        <form onSubmit={submit} className="mt-5 grid gap-4 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          <label className="text-sm font-medium">
            날짜
            <input name="movement_date" type="date" required defaultValue={today()} className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            품목명
            <input name="item_name" list="supply-items" required maxLength={120} className={inputClass} />
            <datalist id="supply-items">{stock.map((item) => <option key={item.itemName} value={item.itemName} />)}</datalist>
          </label>
          <label className="text-sm font-medium">
            단위
            <input name="unit" required maxLength={24} placeholder="포, kg, 병" className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            변동 구분
            <select name="direction" className={inputClass}>
              <option value="in">입고 (+)</option>
              <option value="out">급여·소모 (-)</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            수량
            <input name="quantity" type="number" min="0.001" step="0.001" required className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            부족 알림 기준
            <input name="low_stock_threshold" type="number" min="0" step="0.001" defaultValue="5" required className={inputClass} />
          </label>
          <label className="text-sm font-medium sm:col-span-2 lg:col-span-3">
            변동 사유
            <input name="reason" required maxLength={300} placeholder="구매 입고, 급여, 폐기 등" className={inputClass} />
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2 lg:col-span-3">{error}</p>}
          <div className="flex gap-3 sm:col-span-2 lg:col-span-3">
            <button type="button" onClick={() => setShowForm(false)} className={`${buttonClass} flex-1 border border-stone-300 text-stone-700`}>
              취소
            </button>
            <button disabled={pending} className={`${buttonClass} flex-1 bg-brand-700 text-white`}>
              {pending ? "저장 중..." : "입출고 저장"}
            </button>
          </div>
        </form>
      )}

      <section className="mt-6 rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
        <h2 className="font-bold">입출고 이력</h2>
        {movements.length === 0 ? (
          <EmptyHistory message="입출고 이력이 없습니다." />
        ) : (
          <>
            <div className="mt-4 space-y-3 md:hidden">
              {movements.map((item) => (
                <article key={item.id} className="rounded-lg border border-stone-200 p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{item.item_name}</p>
                    <time className="text-xs text-stone-500">{item.movement_date}</time>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className={`inline-flex items-center gap-1 ${item.quantity_change >= 0 ? "text-brand-700" : "text-orange-700"}`}>
                      {item.quantity_change >= 0 ? <ArrowDownToLine size={15} /> : <ArrowUpFromLine size={15} />}
                      {item.quantity_change >= 0 ? "입고" : "급여·소모"}
                    </span>
                    <span className="font-semibold">{item.quantity_change > 0 ? "+" : ""}{formatQuantity(Number(item.quantity_change))} {item.unit}</span>
                  </div>
                  <p className="mt-1 text-xs text-stone-500">{item.reason} · 잔여 {formatQuantity(Number(item.current_quantity))} {item.unit}</p>
                </article>
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead><tr className="border-b border-stone-200 text-xs text-stone-500">
                  <th className="px-3 py-3 font-medium">날짜</th><th className="px-3 py-3 font-medium">품목</th><th className="px-3 py-3 font-medium">사유</th><th className="px-3 py-3 text-right font-medium">변동량</th><th className="px-3 py-3 text-right font-medium">현재 잔여</th>
                </tr></thead>
                <tbody>{movements.map((item) => (
                  <tr key={item.id} className="border-b border-stone-100 last:border-0">
                    <td className="px-3 py-3">{item.movement_date}</td><td className="px-3 py-3 font-medium">{item.item_name}</td><td className="px-3 py-3 text-stone-500">{item.reason}</td>
                    <td className={`px-3 py-3 text-right ${item.quantity_change >= 0 ? "text-brand-700" : "text-orange-700"}`}>{item.quantity_change > 0 ? "+" : ""}{formatQuantity(Number(item.quantity_change))} {item.unit}</td>
                    <td className="px-3 py-3 text-right font-semibold">{formatQuantity(Number(item.current_quantity))} {item.unit}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </section>
  );
}

function EmptyHistory({ message }: { message: string }) {
  return <div className="mt-4 rounded-lg border border-dashed border-stone-300 px-4 py-9 text-center text-sm text-stone-500">{message}</div>;
}

function isPositiveLivestock(type: LivestockChangeType) {
  return type === "stocking" || type === "breeding";
}

function finishMutation(
  result: MutationResult,
  onSuccess: () => void,
  setError: (message: string) => void
) {
  if (result.error) {
    setError(result.error);
  } else {
    onSuccess();
  }
}
