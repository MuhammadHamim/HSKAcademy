import { Sparkles } from "lucide-react";

export function ComingSoon({
  title = "Updates are coming soon",
  description = "This content is being prepared. Please check back soon.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="grid justify-items-center gap-2 rounded-md border border-amber-200 bg-linear-to-br from-amber-50 to-white px-5 py-10 text-center dark:border-amber-400/30 dark:from-amber-500/10 dark:to-slate-900">
      <Sparkles className="text-amber-600 dark:text-amber-300" size={24} aria-hidden />
      <h3 className="text-base font-bold text-stone-900 dark:text-slate-100">{title}</h3>
      <p className="max-w-lg text-sm leading-relaxed text-stone-600 dark:text-slate-300">{description}</p>
    </div>
  );
}
