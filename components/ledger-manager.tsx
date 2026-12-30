"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Download, Eye, LoaderCircle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import * as XLSX from "xlsx";
import {
  createReceiptPreviewUrl,
  deleteTransaction,
  saveTransaction,
  type TransactionInput
} from "@/app/(dashboard)/data-actions";
import { formatKrw } from "@/lib/format";
import type { Database, TaxType, TransactionType } from "@/types/database";

type Transaction = Database["public"]["Tables"]["transactions"]["Row"];
type Partner = Database["public"]["Tables"]["partners"]["Row"];

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60";
const inputClass =
  "mt-1.5 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100";

export function LedgerManager({
  transactions,
  partners,
  month,
  businessName
}: {
  transactions: Transaction[];
  partners: Partner[];
  month: string;
  businessName: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | TransactionType>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [preview, setPreview] = useState<{
    name: string;
    reference: string;
    url?: string;
    loading: boolean;
    error?: string;
  } | null>(null);

  const partnersById = useMemo(() => new Map(partners.map((item) => [item.id, item])), [partners]);
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return transactions.filter((item) => {
      if (filter !== "all" && item.transaction_type !== filter) return false;
      if (!query) return true;
      return (
        item.item_name.toLocaleLowerCase().includes(query) ||
        (item.partner_id ? partnersById.get(item.partner_id)?.name.toLocaleLowerCase().includes(query) : false)
      );
    });
  }, [filter, partnersById, search, transactions]);

  const totalSales = transactions
    .filter((item) => item.transaction_type === "sale")
    .reduce((sum, item) => sum + Number(item.amount) + Number(item.vat_amount), 0);
  const totalPurchases = transactions
    .filter((item) => item.transaction_type === "purchase")
    .reduce((sum, item) => sum + Number(item.amount) + Number(item.vat_amount), 0);

  function downloadTaxWorkbook() {
    if (transactions.length === 0) {
      window.alert(`${month}에 내보낼 거래 내역이 없습니다.`);
      return;
    }

    const headers = [
      "일자",
      "구분",
      "과세유형",
      "거래처명",
      "사업자등록번호",
      "품목명",
      "공급가액",
      "부가세",
      "합계금액",
      "비고"
    ];
    const rows = transactions.map((item) => {
      const partner = item.partner_id ? partnersById.get(item.partner_id) : undefined;
      return [
        item.transaction_date,
        item.transaction_type === "sale" ? "매출" : "매입",
        item.tax_type === "exempt" ? "면세" : item.tax_type === "withholding" ? "원천징수" : "과세",
        partner?.name ?? "",
        partner?.business_number ?? "",
        item.item_name,
        Number(item.amount),
        Number(item.vat_amount),
        Number(item.amount) + Number(item.vat_amount),
        item.notes ?? ""
      ] as (string | number)[];
    });

    const workbook = XLSX.utils.book_new();
    const allRows = [headers, ...rows];
    const allSheet = XLSX.utils.aoa_to_sheet(allRows);
    formatWorksheet(allSheet, allRows);
    XLSX.utils.book_append_sheet(workbook, allSheet, "전체거래내역");

    const addFilteredSheet = (
      sheetName: string,
      type: TransactionType
    ) => {
      const filteredRows = rows.filter((row) => row[1] === (type === "sale" ? "매출" : "매입"));
      const totals = filteredRows.reduce(
        (sum, row) => {
          sum.supply += Number(row[6]);
          sum.vat += Number(row[7]);
          sum.total += Number(row[8]);
          return sum;
        },
        { supply: 0, vat: 0, total: 0 }
      );
      const sheetRows = [
        headers,
        ...filteredRows,
        ["합계", "", "", "", "", "", totals.supply, totals.vat, totals.total, ""]
      ];
      const sheet = XLSX.utils.aoa_to_sheet(sheetRows);
      formatWorksheet(sheet, sheetRows, true);
      XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
    };

    addFilteredSheet("매출내역", "sale");
    addFilteredSheet("매입내역_환급용", "purchase");

    const safeBusinessName =
      businessName.normalize("NFKC").replace(/[^\p{L}\p{N}_-]/gu, "") || "사업장";
    XLSX.writeFile(workbook, `세무자료_${safeBusinessName}_${month}.xlsx`);
  }

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }

  function closeModal() {
    setEditing(null);
    setModalOpen(false);
  }

  async function openReceiptPreview(item: Transaction) {
    const reference = item.receipt_url || item.receipt_image_url;
    if (!reference) return;
    setPreview({ name: item.item_name, reference, loading: true });
    const result = await createReceiptPreviewUrl(reference);
    if ("error" in result) {
      setPreview({ name: item.item_name, reference, loading: false, error: result.error });
      return;
    }
    setPreview({ name: item.item_name, reference, url: result.url, loading: false });
  }

  async function handleDelete(item: Transaction) {
    if (!window.confirm(`"${item.item_name}" 내역을 삭제할까요?`)) return;
    const result = await deleteTransaction(item.id);
    if (result.error) {
      window.alert(result.error);
      return;
    }
    router.refresh();
    if (result.warning) {
      window.alert(result.warning);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-700">사업 장부</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">매출·매입 장부</h1>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            onClick={downloadTaxWorkbook}
            className={`${buttonClass} border border-stone-300 bg-white text-stone-700 hover:bg-stone-50`}
          >
            <Download size={18} /> 세무자료 엑셀 다운로드
          </button>
          <button onClick={openCreate} className={`${buttonClass} bg-brand-700 text-white hover:bg-brand-900`}>
            <Plus size={18} /> 거래 등록
          </button>
        </div>
      </div>

      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          { title: "총 매출", value: totalSales, style: "text-brand-700" },
          { title: "총 매입", value: totalPurchases, style: "text-orange-700" },
          { title: "예상 순이익", value: totalSales - totalPurchases, style: "text-stone-900" }
        ].map((item) => (
          <article key={item.title} className="rounded-xl border border-stone-200 bg-white p-5">
            <p className="text-sm text-stone-500">{item.title}</p>
            <p className={`mt-3 break-words text-xl font-bold sm:text-2xl ${item.style}`}>
              {formatKrw(item.value)}
            </p>
          </article>
        ))}
      </section>

      <section className="mt-6 rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex rounded-lg bg-stone-100 p-1" aria-label="거래 구분 필터">
            {([
              ["all", "전체"],
              ["sale", "매출"],
              ["purchase", "매입"]
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                aria-pressed={filter === key}
                className={`min-h-10 flex-1 rounded-md px-4 text-sm font-medium md:flex-none ${
                  filter === key ? "bg-white text-brand-700 shadow-sm" : "text-stone-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="relative block md:w-80">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="거래처 또는 품목 검색"
              className="min-h-11 w-full rounded-lg border border-stone-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-600"
            />
          </label>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-stone-300 px-4 py-12 text-center text-sm text-stone-500">
            {transactions.length === 0 ? "이 달에 등록된 거래 내역이 없습니다." : "검색 결과가 없습니다."}
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-3 md:hidden">
              {filtered.map((item) => (
                <TransactionCard
                  key={item.id}
                  item={item}
                  partnerName={item.partner_id ? partnersById.get(item.partner_id)?.name : undefined}
                  onPreview={() => void openReceiptPreview(item)}
                  onEdit={() => {
                    setEditing(item);
                    setModalOpen(true);
                  }}
                  onDelete={() => void handleDelete(item)}
                />
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-xs text-stone-500">
                    <th className="px-3 py-3 font-medium">날짜</th>
                    <th className="px-3 py-3 font-medium">구분</th>
                    <th className="px-3 py-3 font-medium">품목 / 거래처</th>
                    <th className="px-3 py-3 text-right font-medium">공급가액</th>
                    <th className="px-3 py-3 text-right font-medium">부가세</th>
                    <th className="px-3 py-3 text-right font-medium">합계</th>
                    <th className="px-3 py-3 text-right font-medium">영수증 / 관리</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className="border-b border-stone-100 last:border-0">
                      <td className="whitespace-nowrap px-3 py-3.5 text-stone-600">{item.transaction_date}</td>
                      <td className="px-3 py-3.5">
                        <TransactionTypeBadge type={item.transaction_type} />
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="font-medium">{item.item_name}</p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          {item.partner_id ? partnersById.get(item.partner_id)?.name ?? "거래처 없음" : "거래처 없음"}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right">{formatKrw(Number(item.amount))}</td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right text-stone-500">
                        {formatKrw(Number(item.vat_amount))}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold">
                        {formatKrw(Number(item.amount) + Number(item.vat_amount))}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right">
                        {item.receipt_url || item.receipt_image_url ? (
                          <button
                            onClick={() => void openReceiptPreview(item)}
                            aria-label={`${item.item_name} 영수증 보기`}
                            className="mr-2 inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                          >
                            <Eye size={16} /> 영수증 보기
                          </button>
                        ) : null}
                        <RowActions
                          onEdit={() => {
                            setEditing(item);
                            setModalOpen(true);
                          }}
                          onDelete={() => void handleDelete(item)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {modalOpen && (
        <TransactionModal
          key={editing?.id ?? "new-transaction"}
          transaction={editing}
          partners={partners}
          onClose={closeModal}
          onSaved={() => {
            closeModal();
            router.refresh();
          }}
        />
      )}
      {preview && (
        <ReceiptPreview
          key={preview.reference}
          preview={preview}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

function formatWorksheet(
  sheet: XLSX.WorkSheet,
  rows: (string | number)[][],
  hasTotals = false
) {
  sheet["!cols"] = rows[0].map((_, columnIndex) => {
    const widest = rows.reduce((width, row) => {
      const value = row[columnIndex] === undefined ? "" : String(row[columnIndex]);
      const displayWidth = Array.from(value).reduce(
        (sum, character) => sum + (/[^\x00-\x7F]/.test(character) ? 2 : 1),
        0
      );
      return Math.max(width, displayWidth);
    }, 0);
    return { wch: Math.min(40, Math.max(12, widest + 2)) };
  });

  const lastDataRow = hasTotals ? rows.length - 1 : rows.length;
  for (let rowIndex = 1; rowIndex < lastDataRow; rowIndex += 1) {
    for (let columnIndex = 6; columnIndex <= 8; columnIndex += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })];
      if (cell && typeof cell.v === "number") {
        cell.z = "#,##0";
      }
    }
  }

  if (hasTotals) {
    const totalRowIndex = rows.length - 1;
    for (let columnIndex = 6; columnIndex <= 8; columnIndex += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r: totalRowIndex, c: columnIndex })];
      if (cell && typeof cell.v === "number") {
        cell.z = "#,##0";
      }
    }
  }
}

function TransactionTypeBadge({ type }: { type: TransactionType }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        type === "sale" ? "bg-brand-50 text-brand-700" : "bg-orange-50 text-orange-700"
      }`}
    >
      {type === "sale" ? "매출" : "매입"}
    </span>
  );
}

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="inline-flex gap-1">
      <button onClick={onEdit} aria-label="수정" className="rounded-md p-2 text-stone-500 hover:bg-stone-100">
        <Pencil size={16} />
      </button>
      <button onClick={onDelete} aria-label="삭제" className="rounded-md p-2 text-stone-500 hover:bg-red-50 hover:text-red-700">
        <Trash2 size={16} />
      </button>
    </div>
  );
}

function TransactionCard({
  item,
  partnerName,
  onPreview,
  onEdit,
  onDelete
}: {
  item: Transaction;
  partnerName?: string;
  onPreview: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="rounded-lg border border-stone-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TransactionTypeBadge type={item.transaction_type} />
            <span className="text-xs text-stone-500">{item.transaction_date}</span>
          </div>
          <h2 className="mt-2 font-semibold">{item.item_name}</h2>
          <p className="mt-0.5 text-xs text-stone-500">{partnerName || "거래처 없음"}</p>
        </div>
        <RowActions onEdit={onEdit} onDelete={onDelete} />
      </div>
      <div className="mt-4 flex items-end justify-between border-t border-stone-100 pt-3">
        <span className="text-xs text-stone-500">
          공급가 {formatKrw(Number(item.amount))} · 부가세 {formatKrw(Number(item.vat_amount))}
        </span>
        <span className="font-bold">{formatKrw(Number(item.amount) + Number(item.vat_amount))}</span>
      </div>
      {item.receipt_url || item.receipt_image_url ? (
        <button
          onClick={onPreview}
          className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-50 text-sm font-semibold text-brand-700 hover:bg-brand-100"
        >
          <Eye size={16} /> 영수증 보기
        </button>
      ) : null}
    </article>
  );
}

function ReceiptPreview({
  preview,
  onClose
}: {
  preview: { name: string; reference: string; url?: string; loading: boolean; error?: string };
  onClose: () => void;
}) {
  const [imageLoading, setImageLoading] = useState(Boolean(preview.url));
  const [imageError, setImageError] = useState("");

  useEffect(() => {
    if (preview.url) {
      setImageLoading(true);
      setImageError("");
    }
  }, [preview.url]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-3 sm:p-6"
      role="presentation"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`${preview.name} 영수증 미리보기`}
        className="relative flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
          <h2 className="truncate pr-3 text-sm font-semibold">{preview.name} 영수증</h2>
          <button
            onClick={onClose}
            aria-label="미리보기 닫기"
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
          >
            <X size={20} />
          </button>
        </div>
        <div className="relative flex min-h-56 flex-1 items-center justify-center bg-stone-100">
          {(preview.loading || (imageLoading && !imageError)) && (
            <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-stone-100 text-sm text-stone-500">
              <LoaderCircle size={26} className="animate-spin text-brand-700" />
              {preview.loading ? "안전한 미리보기 링크를 준비하고 있습니다..." : "영수증 이미지를 불러오는 중입니다..."}
            </div>
          )}
          {preview.error || imageError ? (
            <p role="alert" className="px-5 py-12 text-center text-sm text-orange-800">
              {preview.error || imageError}
            </p>
          ) : preview.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview.url}
              alt={`${preview.name} 영수증`}
              onLoad={() => setImageLoading(false)}
              onError={() => {
                setImageLoading(false);
                setImageError("영수증 이미지를 불러오지 못했습니다. 링크가 만료되었거나 파일을 사용할 수 없습니다.");
              }}
              className={`max-h-[calc(94dvh-64px)] w-full object-contain ${imageLoading ? "opacity-0" : "opacity-100"}`}
            />
          ) : null}
        </div>
      </section>
    </div>
  );
}

function TransactionModal({
  transaction,
  partners,
  onClose,
  onSaved
}: {
  transaction: Transaction | null;
  partners: Partner[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [transactionType, setTransactionType] = useState<TransactionType>(
    transaction?.transaction_type ?? "sale"
  );
  const [taxType, setTaxType] = useState<Extract<TaxType, "taxable" | "exempt">>(
    transaction?.tax_type === "taxable" ? "taxable" : "exempt"
  );
  const [amount, setAmount] = useState(String(transaction?.amount ?? ""));
  const [vatAmount, setVatAmount] = useState(String(transaction?.vat_amount ?? 0));
  const [totalAmount, setTotalAmount] = useState(
    String(Number(transaction?.amount ?? 0) + Number(transaction?.vat_amount ?? 0))
  );
  const [transactionDate, setTransactionDate] = useState(transaction?.transaction_date ?? today());
  const [itemName, setItemName] = useState(transaction?.item_name ?? "");
  const [partnerId, setPartnerId] = useState(transaction?.partner_id ?? "");
  const [partnerName, setPartnerName] = useState("");
  const [partnerBusinessNumber, setPartnerBusinessNumber] = useState("");
  const [newPartner, setNewPartner] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState(transaction?.receipt_url ?? "");
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState("");
  const [receiptPreviewLoading, setReceiptPreviewLoading] = useState(false);
  const [receiptPreviewError, setReceiptPreviewError] = useState("");
  const [thumbnailLoading, setThumbnailLoading] = useState(false);
  const [ocrPending, setOcrPending] = useState(false);
  const [ocrError, setOcrError] = useState("");
  const [receiptFileName, setReceiptFileName] = useState("");
  const receiptInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const existingReference = transaction?.receipt_url || transaction?.receipt_image_url;
    if (!existingReference) return;

    let active = true;
    setReceiptPreviewLoading(true);
    void createReceiptPreviewUrl(existingReference).then((result) => {
      if (!active) return;
      if ("error" in result) {
        setReceiptPreviewError(result.error);
      } else {
        setReceiptPreviewUrl(result.url);
        setThumbnailLoading(true);
      }
      setReceiptPreviewLoading(false);
    });
    return () => {
      active = false;
    };
  }, [transaction?.receipt_image_url, transaction?.receipt_url]);

  function changeType(type: TransactionType) {
    setTransactionType(type);
    const nextTaxType = type === "sale" ? "exempt" : "taxable";
    setTaxType(nextTaxType);
    const nextVat = nextTaxType === "exempt" ? 0 : Math.round((Number(amount) || 0) * 0.1);
    setVatAmount(String(nextVat));
    setTotalAmount(String((Number(amount) || 0) + nextVat));
  }

  function changeTaxType(type: Extract<TaxType, "taxable" | "exempt">) {
    setTaxType(type);
    const nextVat = type === "exempt" ? 0 : Math.round((Number(amount) || 0) * 0.1);
    setVatAmount(String(nextVat));
    setTotalAmount(String((Number(amount) || 0) + nextVat));
  }

  function changeAmount(value: string) {
    setAmount(value);
    if (taxType === "taxable") {
      const nextVat = Math.round((Number(value) || 0) * 0.1);
      setVatAmount(String(nextVat));
      setTotalAmount(String((Number(value) || 0) + nextVat));
    } else {
      setTotalAmount(String(Number(value) || 0));
    }
  }

  async function analyzeReceipt(file?: File) {
    if (!file) return;
    setOcrError("");
    if (!file.type.startsWith("image/")) {
      setOcrError("이미지 파일을 선택해 주세요.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setOcrError("이미지 용량은 10MB 이하만 업로드할 수 있습니다.");
      return;
    }

    setOcrPending(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/ocr", { method: "POST", body: formData });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          result && typeof result === "object" && "error" in result && typeof result.error === "string"
            ? result.error
            : "영수증 분석에 실패했습니다. 다시 시도해 주세요.";
        throw new Error(message);
      }
      if (!result || typeof result !== "object") {
        throw new Error("영수증 분석 응답을 확인할 수 없습니다.");
      }

      const ocr = result as {
        date: string;
        partner_name: string;
        business_number: string;
        item_name: string;
        supply_amount: number;
        vat_amount: number;
        total_amount: number;
        tax_type: "과세" | "면세";
        receipt_url: string;
      };
      setTransactionDate(ocr.date);
      setItemName(ocr.item_name);
      setAmount(String(ocr.supply_amount));
      setTaxType(ocr.tax_type === "과세" ? "taxable" : "exempt");
      setVatAmount(ocr.tax_type === "면세" ? "0" : String(ocr.vat_amount));
      setTotalAmount(String(ocr.total_amount));
      setReceiptUrl(ocr.receipt_url);
      setReceiptFileName(file.name);
      setReceiptPreviewLoading(true);
      setThumbnailLoading(true);
      const previewResult = await createReceiptPreviewUrl(ocr.receipt_url);
      if ("error" in previewResult) {
        setReceiptPreviewError(previewResult.error);
      } else {
        setReceiptPreviewUrl(previewResult.url);
        setReceiptPreviewError("");
      }
      setReceiptPreviewLoading(false);

      const matchedPartner = partners.find(
        (partner) => partner.name.trim().toLocaleLowerCase() === ocr.partner_name.trim().toLocaleLowerCase()
      );
      if (matchedPartner) {
        setPartnerId(matchedPartner.id);
        setPartnerName("");
        setPartnerBusinessNumber("");
        setNewPartner(false);
      } else if (ocr.partner_name.trim()) {
        setPartnerId("");
        setPartnerName(ocr.partner_name);
        setPartnerBusinessNumber(ocr.business_number);
        setNewPartner(true);
      } else {
        setPartnerId("");
        setPartnerName("");
        setPartnerBusinessNumber("");
        setNewPartner(false);
      }
    } catch (error) {
      setOcrError(error instanceof Error ? error.message : "영수증 분석에 실패했습니다.");
    } finally {
      setOcrPending(false);
      if (receiptInputRef.current) receiptInputRef.current.value = "";
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    const input: TransactionInput = {
      id: transaction?.id,
      transactionDate,
      transactionType,
      taxType,
      itemName,
      amount: Number(formData.get("amount")),
      vatAmount: taxType === "exempt" ? 0 : Number(formData.get("vat_amount")),
      partnerId: newPartner ? undefined : partnerId || undefined,
      newPartnerName: newPartner ? partnerName : undefined,
      newPartnerBusinessNumber: newPartner ? partnerBusinessNumber : undefined,
      receiptUrl: receiptUrl || undefined,
      notes: String(formData.get("notes") ?? "")
    };
    startTransition(async () => {
      const result = await saveTransaction(input);
      if (result.error) {
        setError(result.error);
      } else {
        onSaved();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="transaction-modal-title"
        className="max-h-[94dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-center justify-between">
          <h2 id="transaction-modal-title" className="text-lg font-bold">
            {transaction ? "거래 내역 수정" : "거래 내역 등록"}
          </h2>
          <button onClick={onClose} aria-label="닫기" className="rounded-lg p-2 text-stone-500 hover:bg-stone-100">
            <X size={20} />
          </button>
        </div>
        <div className="mt-4 rounded-xl border border-dashed border-brand-200 bg-brand-50/60 p-4">
          <input
            ref={receiptInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(event) => void analyzeReceipt(event.target.files?.[0])}
          />
          <button
            type="button"
            disabled={ocrPending}
            onClick={() => receiptInputRef.current?.click()}
            className={`${buttonClass} w-full bg-white text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50`}
          >
            {ocrPending ? <LoaderCircle size={18} className="animate-spin" /> : <Camera size={18} />}
            {ocrPending ? "영수증 내용을 분석 중입니다..." : "영수증 촬영 / 이미지 업로드"}
          </button>
          {ocrPending && (
            <p role="status" className="mt-2 flex items-center justify-center gap-2 text-xs text-brand-700">
              <LoaderCircle size={15} className="animate-spin" /> 영수증 내용을 분석 중입니다...
            </p>
          )}
          {receiptFileName && !ocrPending && (
            <p className="mt-2 text-center text-xs text-brand-700">
              이미지 분석 및 보관 완료: {receiptFileName}
            </p>
          )}
          {receiptPreviewLoading && !ocrPending && (
            <p role="status" className="mt-3 flex items-center justify-center gap-2 text-xs text-stone-500">
              <LoaderCircle size={15} className="animate-spin" /> 미리보기 준비 중...
            </p>
          )}
          {receiptPreviewError && <p role="alert" className="mt-2 text-xs text-orange-800">{receiptPreviewError}</p>}
          {receiptPreviewUrl && !receiptPreviewLoading && (
            <div className="mt-3 overflow-hidden rounded-lg border border-stone-200 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={receiptPreviewUrl}
                alt="영수증 미리보기"
                onLoad={() => setThumbnailLoading(false)}
                onError={() => {
                  setThumbnailLoading(false);
                  setReceiptPreviewUrl("");
                  setReceiptPreviewError("영수증 미리보기를 불러오지 못했습니다.");
                }}
                className={`max-h-48 w-full object-contain ${thumbnailLoading ? "hidden" : "block"}`}
              />
              {thumbnailLoading && (
                <div role="status" className="flex h-32 items-center justify-center gap-2 text-sm text-stone-500">
                  <LoaderCircle size={18} className="animate-spin text-brand-700" /> 영수증 이미지를 불러오는 중입니다...
                </div>
              )}
            </div>
          )}
          {receiptUrl && !receiptPreviewUrl && !receiptPreviewError && !receiptPreviewLoading && !receiptFileName && (
            <p className="mt-2 text-center text-xs text-stone-500">기존 영수증 이미지가 첨부되어 있습니다.</p>
          )}
          {ocrError && <p role="alert" className="mt-2 text-sm text-red-700">{ocrError}</p>}
        </div>
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            날짜
            <input name="transaction_date" type="date" required value={transactionDate} onChange={(event) => setTransactionDate(event.target.value)} className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            구분
            <select value={transactionType} onChange={(event) => changeType(event.target.value as TransactionType)} className={inputClass}>
              <option value="sale">매출</option>
              <option value="purchase">매입</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            과세유형
            <select value={taxType} onChange={(event) => changeTaxType(event.target.value as "taxable" | "exempt")} className={inputClass}>
              <option value="exempt">면세</option>
              <option value="taxable">과세</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            품목명
            <input name="item_name" required maxLength={160} value={itemName} onChange={(event) => setItemName(event.target.value)} className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            공급가액
            <input
              name="amount"
              type="number"
              min="0"
              step="1"
              required
              value={amount}
              onChange={(event) => changeAmount(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-medium">
            부가세
            <input
              name="vat_amount"
              type="number"
              min="0"
              step="1"
              required
              readOnly={taxType === "exempt"}
              value={taxType === "exempt" ? "0" : vatAmount}
              onChange={(event) => {
                setVatAmount(event.target.value);
                setTotalAmount(String((Number(amount) || 0) + (Number(event.target.value) || 0)));
              }}
              className={`${inputClass} read-only:bg-stone-50`}
            />
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            합계 금액
            <input
              name="total_amount"
              type="number"
              readOnly
              value={totalAmount}
              className={`${inputClass} bg-stone-50 font-semibold`}
            />
            <span className="mt-1 block text-xs font-normal text-stone-500">{formatKrw(Number(totalAmount) || 0)}</span>
          </label>
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="partner-id" className="text-sm font-medium">거래처</label>
              <button
                type="button"
                onClick={() => {
                  setNewPartner(!newPartner);
                  setPartnerId("");
                }}
                className="text-xs font-semibold text-brand-700"
              >
                {newPartner ? "기존 거래처 선택" : "신규 거래처 등록"}
              </button>
            </div>
            {newPartner ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  name="new_partner_name"
                  maxLength={120}
                  required
                  placeholder="신규 거래처명"
                  value={partnerName}
                  onChange={(event) => setPartnerName(event.target.value)}
                  className={inputClass}
                />
                <input
                  name="new_partner_business_number"
                  maxLength={20}
                  placeholder="사업자번호 (선택)"
                  value={partnerBusinessNumber}
                  onChange={(event) => setPartnerBusinessNumber(event.target.value)}
                  className={inputClass}
                />
              </div>
            ) : (
              <select id="partner-id" name="partner_id" value={partnerId} onChange={(event) => setPartnerId(event.target.value)} className={inputClass}>
                <option value="">거래처 없음</option>
                {partners.map((partner) => (
                  <option key={partner.id} value={partner.id}>{partner.name}</option>
                ))}
              </select>
            )}
          </div>
          <label className="text-sm font-medium sm:col-span-2">
            비고
            <textarea name="notes" rows={2} maxLength={1000} defaultValue={transaction?.notes ?? ""} className={inputClass} />
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">{error}</p>}
          <div className="flex gap-3 pt-1 sm:col-span-2">
            <button type="button" onClick={onClose} className={`${buttonClass} flex-1 border border-stone-300 text-stone-700`}>
              취소
            </button>
            <button disabled={isPending} className={`${buttonClass} flex-1 bg-brand-700 text-white hover:bg-brand-900`}>
              {isPending ? "저장 중..." : "저장"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
