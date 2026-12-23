import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LogoutButton from "@/components/logout-button";

async function DashboardContent() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) {
    redirect("/login");
  }

  const email =
    typeof data.claims.email === "string"
      ? data.claims.email
      : "Creator";

  return (
    <main className="min-h-screen bg-[#F7F5EF]">
      <header className="border-b border-[#E7E5DD] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5">
          <Link href="/" className="text-xl font-black tracking-tight text-[#101B32]">
            BEARILLY<span className="text-[#86A92B]">.</span> CREATORS
          </Link>
          <LogoutButton />
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 py-12">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#78951F]">
          Creator workspace
        </p>

        <h1 className="mt-3 text-3xl font-black tracking-tight text-[#101B32] sm:text-4xl">
          Welcome to your dashboard.
        </h1>

        <p className="mt-3 text-[#718096]">
          Signed in as {email}
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6">
            <p className="text-sm font-semibold text-[#718096]">Your products</p>
            <h2 className="mt-3 text-xl font-bold text-[#101B32]">
              Product workspace
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#718096]">
              Your product creation tools will be available here.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6">
            <p className="text-sm font-semibold text-[#718096]">Documents</p>
            <h2 className="mt-3 text-xl font-bold text-[#101B32]">
              Upload and progress
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#718096]">
              Your document workspace will connect here.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6">
            <p className="text-sm font-semibold text-[#718096]">AI studio</p>
            <h2 className="mt-3 text-xl font-bold text-[#101B32]">
              Create with AI
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#718096]">
              AI-powered product generation is the next development milestone.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F7F5EF] text-[#101B32]">
          Loading your creator workspace...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
