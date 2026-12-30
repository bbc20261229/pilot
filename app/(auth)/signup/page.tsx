import Link from "next/link";
import { SignupForm } from "@/components/auth-forms";

export default function SignupPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
        <Link href="/" className="text-sm font-bold tracking-wide text-brand-700">
          PILOT ERP
        </Link>
        <h1 className="mt-8 text-2xl font-bold">사업장 계정 만들기</h1>
        <p className="mt-2 text-sm text-stone-500">기본 정보를 입력해 ERP를 시작하세요.</p>
        <SignupForm />
      </section>
    </main>
  );
}
