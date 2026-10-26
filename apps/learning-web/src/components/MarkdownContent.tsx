import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { cn } from "@repo/utils";
import { noteSanitizeSchema, rehypeNoteStyleClasses } from "./markdown/sanitize-schema";
import { toEmbedUrl } from "@repo/ui";

type MarkdownContentProps = {
  markdown: string;
  className?: string;
  emptyFallback?: ReactNode;
};

const MARKDOWN_STYLES = [
  "hsk-note-content break-words text-sm leading-relaxed text-stone-700 dark:text-muted-foreground",
  "[&_p]:my-2 [&_p]:leading-relaxed",
  "[&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-stone-900 dark:[&_h1]:text-foreground",
  "[&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-black [&_h2]:text-stone-900 dark:[&_h2]:text-foreground",
  "[&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-stone-900 dark:[&_h3]:text-foreground",
  "[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_li]:pl-0.5",
  "[&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-amber-300 [&_blockquote]:bg-amber-100/50 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_blockquote]:text-stone-600 [&_blockquote]:italic dark:[&_blockquote]:border-amber-500/60 dark:[&_blockquote]:bg-amber-500/10 dark:[&_blockquote]:text-muted-foreground",
  "[&_a]:font-semibold [&_a]:text-red-700 [&_a]:underline [&_a]:decoration-red-300 [&_a]:underline-offset-2 hover:[&_a]:text-red-800 dark:[&_a]:text-amber-300 dark:[&_a]:decoration-amber-500/60 dark:hover:[&_a]:text-amber-200",
  "[&_strong]:font-bold [&_strong]:text-stone-900 dark:[&_strong]:text-foreground",
  "[&_u]:underline [&_u]:decoration-current [&_s]:line-through [&_sub]:align-sub [&_sub]:text-[0.75em] [&_sup]:align-super [&_sup]:text-[0.75em]",
  "[&_code]:rounded [&_code]:bg-stone-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-rose-700 dark:[&_code]:bg-slate-700/70 dark:[&_code]:text-rose-200",
  "[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-stone-700 [&_pre]:bg-stone-900 [&_pre]:p-3 [&_pre]:text-xs [&_pre]:text-stone-100",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-inherit",
  "[&_hr]:my-4 [&_hr]:border-stone-200 dark:[&_hr]:border-border",
  "[&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-xs",
  "[&_th]:border [&_th]:border-stone-200 [&_th]:bg-stone-100 [&_th]:px-2 [&_th]:py-1.5 [&_th]:font-bold [&_th]:text-stone-800 dark:[&_th]:border-border dark:[&_th]:bg-muted dark:[&_th]:text-foreground",
  "[&_td]:border [&_td]:border-stone-200 [&_td]:px-2 [&_td]:py-1.5 dark:[&_td]:border-border",
  "[&_input]:mr-1.5 [&_input]:accent-amber-600",
  "[&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-md [&_img]:border [&_img]:border-stone-200 dark:[&_img]:border-border",
].join(" ");

export function MarkdownContent({
  markdown,
  className,
  emptyFallback = null,
}: MarkdownContentProps) {
  const value = markdown.trim();

  if (!value) {
    return <>{emptyFallback}</>;
  }

  return (
    <div className={cn(MARKDOWN_STYLES, className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeNoteStyleClasses, [rehypeSanitize, noteSanitizeSchema]]}
        components={{
          a: ({ node: _node, ...props }) => (
            <a {...props} target="_blank" rel="noreferrer noopener" />
          ),
          iframe: ({ node: _node, src, ...props }) => {
            const safeSrc = typeof src === "string" ? toEmbedUrl(src) : null;
            return safeSrc ? (
              <iframe
                {...props}
                src={safeSrc}
                title="Embedded video"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="my-4 aspect-video w-full rounded-xl border border-border"
              />
            ) : null;
          },
          span: ({ node: _node, className, children }) => {
            const classes = typeof className === "string" ? className.split(/\s+/) : [];
            const color = classes.find((value) => /^hsk-note-color-[\da-f]{6}$/i.test(value))?.slice(-6);
            const backgroundColor = classes.find((value) => /^hsk-note-bg-[\da-f]{6}$/i.test(value))?.slice(-6);
            const fontSize = classes.find((value) => /^hsk-note-size-(12|14|18|24|30|36|48|60)px$/.test(value))?.match(/\d+/)?.[0];
            return <span className={className} style={{ color: color ? `#${color}` : undefined, backgroundColor: backgroundColor ? `#${backgroundColor}` : undefined, fontSize: fontSize ? `${fontSize}px` : undefined }}>{children}</span>;
          },
        }}
      >
        {value}
      </ReactMarkdown>
    </div>
  );
}
