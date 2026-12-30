"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { BusinessType } from "@/types/database";

export type AuthFormState = {
  error?: string;
  message?: string;
};

export async function signInAction(
  _previousState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "이메일과 비밀번호를 입력해 주세요." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "로그인에 실패했습니다. 이메일과 비밀번호를 확인해 주세요." };
  }

  redirect("/dashboard");
}

export async function signUpAction(
  _previousState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const businessName = String(formData.get("business_name") ?? "").trim();
  const requestedBusinessType = String(formData.get("business_type") ?? "");

  if (!email || !password || !businessName) {
    return { error: "이메일, 비밀번호, 상호명을 모두 입력해 주세요." };
  }

  if (password.length < 6) {
    return { error: "비밀번호는 6자 이상 입력해 주세요." };
  }

  if (!["livestock", "freelancer"].includes(requestedBusinessType)) {
    return { error: "업종을 선택해 주세요." };
  }

  const businessType = requestedBusinessType as BusinessType;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        business_name: businessName,
        business_type: businessType
      }
    }
  });

  if (error) {
    return { error: "회원가입에 실패했습니다. 입력 정보를 확인해 주세요." };
  }

  if (data.session) {
    redirect("/dashboard");
  }

  return {
    message: "가입 요청이 완료되었습니다. 이메일 인증을 마치면 로그인할 수 있습니다."
  };
}

export async function signOutAction() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw new Error(`로그아웃에 실패했습니다: ${error.message}`);
  }

  redirect("/login");
}
