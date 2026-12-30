import Link from "next/link";
import { LoginForm } from "@/components/auth-forms";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
        <Link href="/" className="text-sm font-bold tracking-wide text-brand-700">
          PILOT ERP
        </Link>
        <h1 className="mt-8 text-2xl font-bold">다시 오신 것을 환영합니다</h1>
        <p className="mt-2 text-sm text-stone-500">이메일과 비밀번호로 로그인해 주세요.</p>
        <LoginForm />
      </section>
    </main>
  );
}
