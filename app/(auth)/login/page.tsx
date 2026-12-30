import Link from "next/link";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
        <Link href="/" className="text-sm font-bold tracking-wide text-brand-700">
          PILOT ERP
        </Link>
        <h1 className="mt-8 text-2xl font-bold">다시 오신 것을 환영합니다</h1>
        <p className="mt-2 text-sm text-stone-500">계정 인증 연결을 준비 중입니다.</p>
        <form className="mt-7 space-y-4">
          <label className="block text-sm font-medium">
            이메일
            <input
              type="email"
              placeholder="name@example.com"
              className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-brand-600"
            />
          </label>
          <label className="block text-sm font-medium">
            비밀번호
            <input
              type="password"
              placeholder="비밀번호"
              className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-brand-600"
            />
          </label>
          <button
            type="button"
            disabled
            className="w-full rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white opacity-60"
          >
            Supabase 인증 설정 후 로그인 가능
          </button>
        </form>
      </section>
    </main>
  );
}
