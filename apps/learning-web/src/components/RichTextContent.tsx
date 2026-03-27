import { cn } from "@repo/utils";

type RichTextContentProps = {
  html?: string;
  className?: string;
};

function hasHtmlMarkup(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

export function RichTextContent({ html, className }: RichTextContentProps) {
  const value = (html ?? "").trim();

  if (!value) {
    return (
      <p className={cn("text-sm text-stone-500", className)}>
        No explanation yet.
      </p>
    );
  }

  if (!hasHtmlMarkup(value)) {
    return (
      <p className={cn("text-sm leading-relaxed text-stone-700", className)}>
        {value}
      </p>
    );
  }

  return (
    <div
      className={cn(
        "text-sm leading-relaxed text-stone-700 [&_h1]:mt-3 [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-stone-900 [&_h2]:mt-3 [&_h2]:text-xl [&_h2]:font-black [&_h2]:text-stone-900 [&_h3]:mt-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-stone-900 [&_p]:my-2 [&_p]:leading-relaxed [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-amber-300 [&_blockquote]:bg-amber-50 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_a]:font-semibold [&_a]:text-red-700 [&_a]:underline [&_code]:rounded-md [&_code]:bg-stone-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-stone-900 [&_pre]:p-3 [&_pre]:text-stone-100",
        className,
      )}
      // Content is authored through trusted admin rich-text workflows.
      dangerouslySetInnerHTML={{ __html: value }}
    />
  );
}
