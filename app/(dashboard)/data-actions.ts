"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { LivestockChangeType, TaxType, TransactionType } from "@/types/database";

export type MutationResult = { error?: string; warning?: string; success?: true };
export type ReceiptPreviewResult = { url: string } | { error: string };

export type TransactionInput = {
  id?: string;
  transactionDate: string;
  transactionType: TransactionType;
  taxType: Extract<TaxType, "taxable" | "exempt">;
  itemName: string;
  amount: number;
  vatAmount: number;
  partnerId?: string;
  newPartnerName?: string;
  newPartnerBusinessNumber?: string;
  receiptUrl?: string;
  notes?: string;
};

export async function saveTransaction(input: TransactionInput): Promise<MutationResult> {
  const itemName = input.itemName.trim();
  const newPartnerName = input.newPartnerName?.trim() ?? "";
  if (!input.transactionDate || !itemName) {
    return { error: "날짜와 품목명을 입력해 주세요." };
  }
  if (
    !Number.isFinite(input.amount) ||
    input.amount < 0 ||
    !Number.isFinite(input.vatAmount) ||
    input.vatAmount < 0
  ) {
    return { error: "금액을 올바르게 입력해 주세요." };
  }
  if (input.taxType === "exempt" && input.vatAmount !== 0) {
    return { error: "면세 거래의 부가세는 0원이어야 합니다." };
  }
  if (newPartnerName.length > 120) {
    return { error: "거래처명은 120자 이내로 입력해 주세요." };
  }

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "로그인이 필요합니다." };
  }
  const receiptUrl = input.receiptUrl?.trim() || null;
  if (receiptUrl && !isOwnedReceiptPath(receiptUrl, user.id)) {
    return { error: "본인 계정에 업로드한 영수증 이미지만 첨부할 수 있습니다." };
  }

  let partnerId = input.partnerId || null;
  let createdPartnerId: string | null = null;
  if (newPartnerName) {
    const { data: partner, error } = await supabase
      .from("partners")
      .insert({
        user_id: user.id,
        name: newPartnerName,
        business_number: input.newPartnerBusinessNumber?.trim() || null,
        partner_type: input.transactionType === "sale" ? "customer" : "supplier"
      })
      .select("id")
      .single();
    if (error) {
      return { error: `거래처를 등록하지 못했습니다: ${error.message}` };
    }
    partnerId = partner.id;
    createdPartnerId = partner.id;
  }

  const transaction = {
    user_id: user.id,
    transaction_date: input.transactionDate,
    transaction_type: input.transactionType,
    tax_type: input.taxType,
    amount: input.amount,
    vat_amount: input.vatAmount,
    item_name: itemName,
    partner_id: partnerId,
    receipt_url: receiptUrl,
    notes: input.notes?.trim() || null,
    updated_at: new Date().toISOString()
  };

  let saveError: { message: string } | null = null;
  if (input.id) {
    const { data, error } = await supabase
      .from("transactions")
      .update(transaction)
      .eq("id", input.id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();
    saveError = error;
    if (!error && !data) {
      saveError = { message: "수정할 거래 내역을 찾지 못했습니다." };
    }
  } else {
    const { error } = await supabase.from("transactions").insert(transaction);
    saveError = error;
  }

  if (saveError) {
    if (createdPartnerId) {
      const { error: cleanupError } = await supabase
        .from("partners")
        .delete()
        .eq("id", createdPartnerId)
        .eq("user_id", user.id);
      if (cleanupError) {
        return {
          error: `내역 저장 실패: ${saveError.message}. 신규 거래처 정리도 실패했습니다: ${cleanupError.message}`
        };
      }
    }
    return { error: `내역을 저장하지 못했습니다: ${saveError.message}` };
  }

  revalidatePath("/ledger");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteTransaction(id: string): Promise<MutationResult> {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "로그인이 필요합니다." };
  }

  const { data: transaction, error: lookupError } = await supabase
    .from("transactions")
    .select("receipt_url, receipt_image_url")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (lookupError) {
    return { error: `거래 내역을 확인하지 못했습니다: ${lookupError.message}` };
  }
  if (!transaction) {
    return { error: "삭제할 거래 내역을 찾지 못했습니다." };
  }

  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) {
    return { error: `내역을 삭제하지 못했습니다: ${error.message}` };
  }

  let warning: string | undefined;
  const receiptReference = transaction.receipt_url || transaction.receipt_image_url;
  if (receiptReference && !/^https?:\/\//i.test(receiptReference)) {
    if (isOwnedReceiptPath(receiptReference, user.id)) {
      const { error: storageError } = await supabase.storage.from("receipts").remove([receiptReference]);
      if (storageError) {
        warning = `거래 내역은 삭제했지만 영수증 파일 정리에 실패했습니다: ${storageError.message}`;
      }
    } else {
      warning = "거래 내역은 삭제했지만 본인 소유 경로가 아닌 영수증 파일은 삭제하지 않았습니다.";
    }
  }

  revalidatePath("/ledger");
  revalidatePath("/dashboard");
  return { success: true, ...(warning ? { warning } : {}) };
}

function isOwnedReceiptPath(path: string, userId: string) {
  return (
    path.startsWith(`${userId}/`) &&
    !path.includes("..") &&
    !path.includes("\\") &&
    !path.startsWith("/") &&
    !path.includes("?") &&
    !path.includes("#")
  );
}

export async function createReceiptPreviewUrl(reference: string): Promise<ReceiptPreviewResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: "로그인 후 영수증을 볼 수 있습니다." };
  }

  const receiptReference = reference.trim();
  if (/^https?:\/\//i.test(receiptReference)) {
    try {
      const url = new URL(receiptReference);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        return { error: "저장된 영수증 URL 형식이 올바르지 않습니다." };
      }
      return { url: url.toString() };
    } catch {
      return { error: "저장된 영수증 URL 형식이 올바르지 않습니다." };
    }
  }

  if (!isOwnedReceiptPath(receiptReference, user.id)) {
    return { error: "본인 계정의 영수증 경로가 아니어서 미리볼 수 없습니다." };
  }

  const { data, error } = await supabase.storage
    .from("receipts")
    .createSignedUrl(receiptReference, 3600);
  if (error || !data?.signedUrl) {
    return { error: "영수증 미리보기 링크를 만들지 못했습니다. Storage 설정을 확인해 주세요." };
  }
  return { url: data.signedUrl };
}

export async function addLivestockMovement(input: {
  changeDate: string;
  species: string;
  changeType: LivestockChangeType;
  headCount: number;
  unitPrice?: number;
  notes?: string;
}): Promise<MutationResult> {
  const species = input.species.trim();
  if (!input.changeDate || !species || !Number.isInteger(input.headCount) || input.headCount <= 0) {
    return { error: "날짜, 축종, 1마리 이상의 두수를 입력해 주세요." };
  }
  if (input.unitPrice !== undefined && (!Number.isFinite(input.unitPrice) || input.unitPrice < 0)) {
    return { error: "단가를 올바르게 입력해 주세요." };
  }

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "로그인이 필요합니다." };
  }

  const { error } = await supabase.rpc("record_livestock_movement", {
    p_change_date: input.changeDate,
    p_species: species,
    p_change_type: input.changeType,
    p_head_count: input.headCount,
    p_unit_price: input.unitPrice ?? null,
    p_notes: input.notes?.trim() || null
  });
  if (error) {
    const message = error.message.includes("cannot become negative")
      ? "현재 사육 두수보다 많이 출하하거나 폐사 처리할 수 없습니다."
      : `가축 변동을 저장하지 못했습니다: ${error.message}`;
    return { error: message };
  }

  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function addSupplyMovement(input: {
  movementDate: string;
  itemName: string;
  unit: string;
  direction: "in" | "out";
  quantity: number;
  lowStockThreshold: number;
  reason: string;
}): Promise<MutationResult> {
  const itemName = input.itemName.trim();
  const unit = input.unit.trim();
  const reason = input.reason.trim();
  if (!input.movementDate || !itemName || !unit || !reason) {
    return { error: "날짜, 품목명, 단위, 변동사유를 입력해 주세요." };
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return { error: "수량은 0보다 크게 입력해 주세요." };
  }
  if (!Number.isFinite(input.lowStockThreshold) || input.lowStockThreshold < 0) {
    return { error: "부족 알림 기준을 0 이상으로 입력해 주세요." };
  }

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "로그인이 필요합니다." };
  }

  const { error } = await supabase.rpc("record_supply_movement", {
    p_item_name: itemName,
    p_unit: unit,
    p_quantity_change: input.direction === "in" ? input.quantity : -input.quantity,
    p_low_stock_threshold: input.lowStockThreshold,
    p_reason: reason,
    p_movement_date: input.movementDate
  });
  if (error) {
    const message = error.message.includes("Insufficient stock")
      ? "현재 재고보다 많이 출고할 수 없습니다."
      : error.message.includes("Unit does not match")
        ? "이미 등록된 품목과 단위가 다릅니다. 기존 단위를 사용해 주세요."
        : `재고 변동을 저장하지 못했습니다: ${error.message}`;
    return { error: message };
  }

  revalidatePath("/inventory");
  return { success: true };
}
