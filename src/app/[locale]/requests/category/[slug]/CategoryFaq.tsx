/**
 * Server-rendered questions and answers under a category page, so the page has
 * useful text in the first HTML even when few requests are live. Answers only
 * describe how CauseKind works today; no FAQPage schema (Google stopped showing
 * FAQ rich results in 2026, and the page text is what matters).
 */
export type FaqItem = { q: string; a: string };

export function CategoryFaq({ id, heading, items }: { id: string; heading: string; items: FaqItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mx-auto w-full max-w-7xl px-4 pb-12 sm:px-10">
      <h2 id={id} className="mb-4 text-xl font-bold text-stone-900 dark:text-stone-100 sm:text-2xl">
        {heading}
      </h2>
      <div className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white/80 dark:divide-white/10 dark:border-white/10 dark:bg-white/5">
        {items.map((item) => (
          <details key={item.q} className="group px-4 py-3.5 sm:px-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-stone-800 dark:text-stone-100 sm:text-base">
              {item.q}
              <span aria-hidden="true" className="text-[#b04a15] transition-transform group-open:rotate-45 dark:text-[#e07b3a]">+</span>
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
