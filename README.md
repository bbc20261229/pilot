# Pilot ERP

## Supabase 인증 설정

1. `.env.local`에 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 설정합니다.
2. 기존 데이터베이스에는 Supabase SQL Editor에서 `supabase/migrations/20261230000000_livestock_mvp.sql`과 `supabase/migrations/20261230010000_receipt_ocr.sql`을 실행합니다. 새 데이터베이스는 `supabase/schema.sql`을 실행합니다.
3. Supabase Authentication에서 이메일 인증 및 사이트 URL을 프로젝트에 맞게 설정합니다.
4. `.env.local`에 서버 전용 `GEMINI_API_KEY`도 설정하면 장부에서 영수증 OCR을 사용할 수 있습니다.
5. `npm run dev`로 실행합니다.

## 축산 MVP

로그인 후 `/ledger`에서 매출·매입을 관리하고 `/inventory`에서 가축 및 사료·약품 변동을 기록할 수 있습니다. 거래·재고 데이터는 로그인 사용자 ID로 범위가 제한되며, RLS 정책도 함께 적용됩니다.
