import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { noteSanitizeSchema } from "@/components/markdown/sanitize-schema";

export function grammarNoteToEditorHtml(content: string): string {
  if (/^\s*</.test(content)) return content;
  const rendered = renderToStaticMarkup(
    <div>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, noteSanitizeSchema]]}
      >
        {content}
      </ReactMarkdown>
    </div>,
  );
  return new DOMParser().parseFromString(rendered, "text/html").body.firstElementChild?.innerHTML ?? "";
}
