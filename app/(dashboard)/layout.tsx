import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("business_name, business_type")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`사업장 정보를 불러오지 못했습니다: ${error.message}`);
  }

  return (
    <DashboardShell
      businessName={profile?.business_name || "내 사업장"}
      businessType={profile?.business_type ?? "livestock"}
    >
      {children}
    </DashboardShell>
  );
}
