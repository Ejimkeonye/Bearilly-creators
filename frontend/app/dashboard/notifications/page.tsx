import { Suspense } from "react";
import { redirect } from "next/navigation";
import DashboardHeader from "@/components/dashboard-header";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Notifications" };

async function ProtectedHistory() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) redirect("/login");
  return <DashboardHeader history />;
}

export default function NotificationsPage() {
  return (
    <main className="min-h-screen bg-[#F7F5EF] text-[#101B32]">
      <Suspense fallback={<p role="status" className="p-8 text-center">Loading notifications…</p>}>
        <ProtectedHistory />
      </Suspense>
    </main>
  );
}
