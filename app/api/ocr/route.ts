import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif"
};

const receiptSchema = {
  type: Type.OBJECT,
  properties: {
    date: { type: Type.STRING, format: "date" },
    partner_name: { type: Type.STRING },
    business_number: { type: Type.STRING },
    item_name: { type: Type.STRING },
    supply_amount: { type: Type.NUMBER },
    vat_amount: { type: Type.NUMBER },
    total_amount: { type: Type.NUMBER },
    tax_type: { type: Type.STRING, format: "enum", enum: ["과세", "면세"] }
  },
  required: [
    "date",
    "partner_name",
    "business_number",
    "item_name",
    "supply_amount",
    "vat_amount",
    "total_amount",
    "tax_type"
  ]
};

type ReceiptResult = {
  date: string;
  partner_name: string;
  business_number: string;
  item_name: string;
  supply_amount: number;
  vat_amount: number;
  total_amount: number;
  tax_type: "과세" | "면세";
};

function isReceiptResult(value: unknown): value is ReceiptResult {
  if (!value || typeof value !== "object") return false;
  const receipt = value as Record<string, unknown>;
  const validDate =
    typeof receipt.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(receipt.date) &&
    !Number.isNaN(Date.parse(`${receipt.date}T00:00:00Z`)) &&
    new Date(`${receipt.date}T00:00:00Z`).toISOString().slice(0, 10) === receipt.date;
  return (
    validDate &&
    typeof receipt.partner_name === "string" &&
    typeof receipt.business_number === "string" &&
    typeof receipt.item_name === "string" &&
    typeof receipt.supply_amount === "number" &&
    Number.isFinite(receipt.supply_amount) &&
    receipt.supply_amount >= 0 &&
    typeof receipt.vat_amount === "number" &&
    Number.isFinite(receipt.vat_amount) &&
    receipt.vat_amount >= 0 &&
    typeof receipt.total_amount === "number" &&
    Number.isFinite(receipt.total_amount) &&
    receipt.total_amount >= 0 &&
    (receipt.tax_type === "과세" || receipt.tax_type === "면세")
  );
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return errorResponse("로그인 후 영수증을 분석할 수 있습니다.", 401);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return errorResponse("GEMINI_API_KEY가 설정되지 않았습니다. 서버 환경변수를 확인해 주세요.", 503);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_FILE_SIZE + 64 * 1024) {
    return errorResponse("이미지 용량은 10MB 이하만 업로드할 수 있습니다.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("이미지 요청을 읽지 못했습니다. 다시 선택해 주세요.", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return errorResponse("분석할 영수증 이미지를 선택해 주세요.", 400);
  }
  if (file.size > MAX_FILE_SIZE) {
    return errorResponse("이미지 용량은 10MB 이하만 업로드할 수 있습니다.", 413);
  }
  const extension = MIME_EXTENSIONS[file.type];
  if (!extension) {
    return errorResponse("JPEG, PNG, WebP, HEIC 형식의 이미지만 사용할 수 있습니다.", 415);
  }

  let receipt: ReceiptResult;
  try {
    const imageBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const genAI = new GoogleGenAI({ apiKey });
    const response = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          inlineData: {
            mimeType: file.type,
            data: imageBase64
          }
        },
        {
          text: "이미지의 영수증 정보를 읽어 구조화하세요. 날짜는 YYYY-MM-DD 형식으로 작성하세요. 거래처명, 사업자번호, 품목명, 공급가액, 부가세, 합계금액을 영수증에서 확인하세요. 확인할 수 없는 문자열은 빈 문자열, 금액은 0으로 반환하세요. 공급가액과 부가세를 구분할 수 없으면 확인 가능한 합계금액을 공급가액에 기록하고 부가세는 0으로 두세요. 과세 여부가 명확하지 않으면 면세로 추측하지 말고 영수증 표시를 기준으로 판단하세요. 영수증이 아니거나 내용을 판독할 수 없으면 빈 날짜와 빈 품목명을 반환하세요."
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: receiptSchema
      }
    });

    const responseText = response.text;
    if (!responseText) {
      return errorResponse("영수증을 분석하지 못했습니다. 더 선명한 이미지로 다시 시도해 주세요.", 422);
    }

    const parsed: unknown = JSON.parse(responseText);
    if (!isReceiptResult(parsed) || !parsed.date || !parsed.item_name.trim()) {
      return errorResponse("영수증 정보를 충분히 인식하지 못했습니다. 날짜와 품목이 보이도록 다시 촬영해 주세요.", 422);
    }
    receipt = parsed;
  } catch {
    return errorResponse("영수증 분석에 실패했습니다. 이미지 품질이나 Gemini API 설정을 확인해 주세요.", 502);
  }

  const originalName = file.name
    .normalize("NFKD")
    .replace(/\.[^.]*$/, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  const safeFilename = `${originalName || "receipt"}.${extension}`;
  const objectPath = `${user.id}/${Date.now()}_${safeFilename}`;
  const { error: uploadError } = await supabase.storage
    .from("receipts")
    .upload(objectPath, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false
    });

  if (uploadError) {
    return errorResponse(
      "영수증 분석은 완료했지만 이미지 저장에 실패했습니다. receipts 버킷과 접근 정책을 확인해 주세요.",
      502
    );
  }

  return NextResponse.json({ ...receipt, receipt_url: objectPath });
}
