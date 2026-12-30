"use client";

import Link from "next/link";
import { useFormState } from "react-dom";
import { signInAction, signUpAction, type AuthFormState } from "@/app/(auth)/actions";

const initialState: AuthFormState = {};
const inputClass =
  "mt-2 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100";

function FormFeedback({ state }: { state: AuthFormState }) {
  if (state.error) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
        {state.error}
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
        {state.message}
      </p>
    );
  }
  return null;
}

export function LoginForm() {
  const [state, formAction] = useFormState(signInAction, initialState);

  return (
    <form action={formAction} className="mt-7 space-y-4">
      <label className="block text-sm font-medium">
        이메일
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="name@example.com"
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        비밀번호
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </label>
      <FormFeedback state={state} />
      <button className="w-full rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white transition hover:bg-brand-900">
        로그인
      </button>
      <p className="text-center text-sm text-stone-500">
        아직 계정이 없으신가요?{" "}
        <Link href="/signup" className="font-semibold text-brand-700 hover:underline">
          회원가입
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const [state, formAction] = useFormState(signUpAction, initialState);

  return (
    <form action={formAction} className="mt-7 space-y-4">
      <label className="block text-sm font-medium">
        상호명
        <input
          name="business_name"
          type="text"
          autoComplete="organization"
          required
          maxLength={120}
          placeholder="사업장 또는 활동명"
          className={inputClass}
        />
      </label>

      <fieldset>
        <legend className="text-sm font-medium">업종</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
            <input
              type="radio"
              name="business_type"
              value="livestock"
              defaultChecked
              className="mt-1 accent-brand-700"
            />
            <span>
              <span className="block text-sm font-semibold">축산 농가</span>
              <span className="mt-1 block text-xs text-stone-500">Livestock</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
            <input
              type="radio"
              name="business_type"
              value="freelancer"
              className="mt-1 accent-brand-700"
            />
            <span>
              <span className="block text-sm font-semibold">프리랜서·1인 기업</span>
              <span className="mt-1 block text-xs text-stone-500">Freelancer</span>
            </span>
          </label>
        </div>
      </fieldset>

      <label className="block text-sm font-medium">
        이메일
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="name@example.com"
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        비밀번호
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          required
          className={inputClass}
        />
        <span className="mt-1 block text-xs font-normal text-stone-500">6자 이상 입력해 주세요.</span>
      </label>
      <FormFeedback state={state} />
      <button className="w-full rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white transition hover:bg-brand-900">
        회원가입
      </button>
      <p className="text-center text-sm text-stone-500">
        이미 계정이 있으신가요?{" "}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          로그인
        </Link>
      </p>
    </form>
  );
}
