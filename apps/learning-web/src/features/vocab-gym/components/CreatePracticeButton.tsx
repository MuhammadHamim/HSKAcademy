import { Plus } from "lucide-react";

export function CreatePracticeButton({
  onClick,
  className = "",
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`test-paper-tab inline-flex min-h-10 items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-black uppercase tracking-[0.1em] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-600 ${className}`}
    >
      <Plus size={15} aria-hidden />
      <span>Create practice</span>
    </button>
  );
}
