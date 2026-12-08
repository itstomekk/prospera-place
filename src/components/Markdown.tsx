/**
 * Markdown.tsx — Shared markdown renderer for listings and comments.
 *
 * Uses react-markdown with GFM + line-break support. Raw HTML is disabled
 * for safety. Bare image URLs (autolinked by GFM) are upgraded to inline
 * <img> tags, preserving the "paste a .jpg URL and it shows as an image"
 * behavior of the previous custom renderer.
 */

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif)(\?.*)?$/i;

interface MarkdownProps {
  children: string;
}

export function Markdown({ children }: MarkdownProps) {
  if (!children) return null;
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkBreaks]}
      components={{
        a: ({ href, children }) => {
          if (href && IMAGE_EXT_RE.test(href)) {
            return (
              <img
                src={href}
                className="my-2 rounded-lg max-w-full"
                loading="lazy"
                alt=""
              />
            );
          }
          return (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline break-all"
            >
              {children}
            </a>
          );
        },
        p: ({ children }) => <p className="mb-3 leading-relaxed last:mb-0">{children}</p>,
        ul: ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1">{children}</ol>,
        strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
        h1: ({ children }) => <h1 className="text-lg font-semibold mb-2">{children}</h1>,
        h2: ({ children }) => <h2 className="text-lg font-semibold mb-2">{children}</h2>,
        h3: ({ children }) => <h3 className="text-base font-semibold mb-2">{children}</h3>,
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
