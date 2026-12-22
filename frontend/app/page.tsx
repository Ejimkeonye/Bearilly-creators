
import Link from "next/link";

const categories = [
  { icon: "📚", title: "E-books & Guides", description: "Turn your knowledge into beautifully designed digital books." },
  { icon: "🎓", title: "Online Courses", description: "Create structured learning experiences people can follow." },
  { icon: "🧠", title: "AI Assistants", description: "Build interactive assistants from your knowledge and documents." },
  { icon: "✍️", title: "Workbooks & Planners", description: "Create practical resources your audience can use every day." },
  { icon: "📝", title: "Quizzes & Assessments", description: "Transform learning materials into engaging assessments." },
  { icon: "🧮", title: "Tools & Calculators", description: "Package useful tools into products people can access online." },
];

const steps = [
  { number: "01", title: "Bring your idea", description: "Start with an idea, document, notes or knowledge you want to share." },
  { number: "02", title: "Generate with AI", description: "Let AI help transform your starting material into a digital product." },
  { number: "03", title: "Customise your product", description: "Edit the content, add your branding and make it your own." },
  { number: "04", title: "Publish and earn", description: "Share your product with the world and build your creator business." },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#F7F5EF] text-[#101B32]">
      <header className="sticky top-0 z-50 border-b border-[#101B32]/10 bg-[#F7F5EF]/95 backdrop-blur">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 lg:px-10">
          <Link href="/" className="text-xl font-black tracking-tight">
            BEARILLY<span className="text-[#91B52B]">.</span>
            <span className="ml-1 text-sm font-semibold">CREATORS</span>
          </Link>

          <div className="hidden items-center gap-9 text-sm font-medium md:flex">
            <Link href="#explore" className="transition hover:text-[#78951F]">Explore</Link>
            <Link href="#how-it-works" className="transition hover:text-[#78951F]">How it works</Link>
            <Link href="#creators" className="transition hover:text-[#78951F]">For creators</Link>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden text-sm font-semibold sm:block">Sign in</Link>
            <Link href="/register" className="rounded-full bg-[#101B32] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#253653]">
              Get started <span aria-hidden="true">→</span>
            </Link>
          </div>
        </nav>
      </header>

      <section className="relative">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-20 md:grid-cols-2 md:py-28 lg:px-10">
          <div className="relative z-10">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#101B32]/10 bg-white px-4 py-2 text-xs font-bold tracking-wide">
              <span className="h-2 w-2 rounded-full bg-[#A5CC36]" />
              YOUR IDEAS. POWERED BY AI.
            </div>

            <h1 className="max-w-2xl text-5xl font-black leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">
              Turn what you know into something <span className="text-[#86A92B]">valuable.</span>
            </h1>

            <p className="mt-7 max-w-xl text-lg leading-8 text-[#101B32]/65">
              Create, customise and sell digital products without needing technical skills. Bring your ideas and let AI help you build something extraordinary.
            </p>

            <div className="mt-9 flex flex-col gap-4 sm:flex-row">
              <Link href="/register" className="rounded-full bg-[#D7F36A] px-8 py-4 text-center font-bold text-[#101B32] shadow-sm transition hover:-translate-y-1 hover:bg-[#c9e85a]">
                Start creating for free →
              </Link>
              <Link href="#how-it-works" className="rounded-full border border-[#101B32]/20 px-8 py-4 text-center font-bold transition hover:bg-white">
                See how it works
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm font-medium text-[#101B32]/60">
              <span>✓ No coding required</span>
              <span>✓ Your ideas, your brand</span>
              <span>✓ Built for creators</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl">
            <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-[#D7F36A]/40 blur-3xl" />
            <div className="relative rounded-[2rem] border border-white bg-white p-5 shadow-2xl shadow-[#101B32]/10 sm:p-8">
              <div className="flex items-center justify-between border-b border-[#101B32]/10 pb-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-[#101B32]/40">Creator studio</p>
                  <h2 className="mt-1 text-lg font-bold">Your next big idea</h2>
                </div>
                <span className="rounded-full bg-[#D7F36A]/40 px-3 py-1.5 text-xs font-bold">AI powered ✦</span>
              </div>

              <div className="mt-6 rounded-2xl bg-[#F7F5EF] p-5">
                <p className="text-sm font-semibold">What would you like to create?</p>
                <div className="mt-4 rounded-xl border border-[#101B32]/10 bg-white p-4 text-sm leading-6 text-[#101B32]/45">
                  A practical guide to starting a successful small business...
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-[#101B32]/45">Your idea starts here</span>
                  <span className="rounded-full bg-[#101B32] px-4 py-2 text-xs font-bold text-white">Generate ↗</span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#101B32]/10 p-4">
                  <span className="text-2xl">📘</span>
                  <p className="mt-3 text-sm font-bold">Digital guide</p>
                  <p className="mt-1 text-xs text-[#101B32]/50">Ready to customise</p>
                </div>
                <div className="rounded-2xl bg-[#D7F36A]/35 p-4">
                  <span className="text-2xl">✨</span>
                  <p className="mt-3 text-sm font-bold">AI generated</p>
                  <p className="mt-1 text-xs text-[#101B32]/60">Your ideas, transformed</p>
                </div>
              </div>
              <p className="mt-5 text-center text-xs text-[#101B32]/40">A new way to bring your knowledge to life.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="explore" className="bg-white px-6 py-20 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-[#86A92B]">What you can create</p>
            <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">One idea. So many possibilities.</h2>
            <p className="mt-5 leading-7 text-[#101B32]/60">Whatever your knowledge or passion, turn it into a digital experience people can learn from, use and enjoy.</p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <article key={category.title} className="group rounded-3xl border border-[#101B32]/10 bg-[#F7F5EF] p-7 transition hover:-translate-y-1 hover:border-[#A5CC36] hover:shadow-xl hover:shadow-[#101B32]/5">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-3xl">{category.icon}</span>
                <h3 className="mt-6 text-xl font-bold">{category.title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#101B32]/60">{category.description}</p>
                <span className="mt-6 inline-block text-sm font-bold text-[#78951F]">Explore possibilities ↗</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="px-6 py-24 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-[#86A92B]">Simple by design</p>
            <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">From idea to income in four steps.</h2>
            <p className="mt-5 leading-7 text-[#101B32]/60">You bring the knowledge. We provide the tools to help you turn it into something people can access and buy.</p>
          </div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <article key={step.number} className="rounded-3xl border border-[#101B32]/10 bg-white p-7">
                <span className="text-4xl font-black text-[#A5CC36]">{step.number}</span>
                <h3 className="mt-7 text-xl font-bold">{step.title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#101B32]/60">{step.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="creators" className="bg-[#101B32] px-6 py-24 text-white lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-12 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-[#D7F36A]">Made for your ambition</p>
            <h2 className="mt-5 text-4xl font-black leading-tight sm:text-5xl">Your knowledge deserves a bigger audience.</h2>
            <p className="mt-6 max-w-xl leading-8 text-white/65">You don&apos;t need to be a developer, designer or technology expert. Focus on what you know while Bearilly Creators helps you bring it to life.</p>
            <Link href="/register" className="mt-9 inline-flex rounded-full bg-[#D7F36A] px-7 py-4 font-bold text-[#101B32] transition hover:bg-[#c9e85a]">Become a creator →</Link>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-3xl bg-white/10 p-6">
              <span className="text-3xl">🎨</span>
              <h3 className="mt-5 font-bold">Create your way</h3>
              <p className="mt-2 text-sm leading-6 text-white/55">Make products that reflect your ideas and identity.</p>
            </div>
            <div className="mt-8 rounded-3xl bg-[#D7F36A] p-6 text-[#101B32]">
              <span className="text-3xl">🌍</span>
              <h3 className="mt-5 font-bold">Reach more people</h3>
              <p className="mt-2 text-sm leading-6 text-[#101B32]/65">Share your products with an audience beyond your network.</p>
            </div>
            <div className="rounded-3xl bg-white/10 p-6">
              <span className="text-3xl">💡</span>
              <h3 className="mt-5 font-bold">Work smarter</h3>
              <p className="mt-2 text-sm leading-6 text-white/55">Use AI to accelerate your creative process.</p>
            </div>
            <div className="mt-8 rounded-3xl bg-white/10 p-6">
              <span className="text-3xl">💰</span>
              <h3 className="mt-5 font-bold">Build your business</h3>
              <p className="mt-2 text-sm leading-6 text-white/55">Publish products and create opportunities to earn.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white px-6 py-24 lg:px-10">
        <div className="mx-auto max-w-7xl rounded-[2rem] bg-[#D7F36A] px-7 py-16 text-center sm:px-14">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[#101B32]/60">Your next chapter starts here</p>
          <h2 className="mx-auto mt-5 max-w-3xl text-4xl font-black tracking-tight sm:text-6xl">Ready to turn your ideas into digital products?</h2>
          <p className="mx-auto mt-6 max-w-xl leading-7 text-[#101B32]/65">Start with what you know. Create something valuable. Share it with the world.</p>
          <Link href="/register" className="mt-9 inline-flex rounded-full bg-[#101B32] px-8 py-4 font-bold text-white transition hover:bg-[#253653]">Start creating today →</Link>
        </div>
      </section>

      <footer className="bg-[#101B32] px-6 py-10 text-white lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <Link href="/" className="text-xl font-black tracking-tight">BEARILLY<span className="text-[#D7F36A]">.</span> CREATORS</Link>
            <p className="mt-2 text-sm text-white/50">Turn your knowledge into digital possibilities.</p>
          </div>
          <div className="flex flex-wrap gap-6 text-sm text-white/65">
            <Link href="#explore" className="hover:text-[#D7F36A]">Explore</Link>
            <Link href="#how-it-works" className="hover:text-[#D7F36A]">How it works</Link>
            <Link href="/login" className="hover:text-[#D7F36A]">Sign in</Link>
            <Link href="/register" className="hover:text-[#D7F36A]">Get started</Link>
          </div>
        </div>
        <div className="mx-auto mt-9 max-w-7xl border-t border-white/10 pt-6 text-xs text-white/40">
         © 2026 Bearilly Creators. All rights reserved.
        </div>
      </footer>
    </main>
  );
}
