export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <section className="max-w-md rounded-2xl border border-brand-line bg-brand-surface p-6 text-center">
        <p className="text-xs font-mono uppercase tracking-wider text-brand-orange-strong">
          Analu · Clínica
        </p>
        <h1 className="mt-2 text-base font-semibold text-brand-dark">
          Analu — Inbox de Conversas
        </h1>
        <p className="mt-2 text-sm text-brand-ink-2">
          Base Next.js App Router e tokens visuais configurados. A interface do
          inbox será construída na Fase 3.
        </p>
      </section>
    </main>
  );
}
