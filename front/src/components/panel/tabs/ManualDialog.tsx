import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { Glyph } from "@/shared/ui/Glyphs";
import { iconButtonClass } from "@/styles/uiStyles";
import type { Manual } from "@/utils/manuals";

/**
 * Estils dels elements que produeix el Markdown dels manuals. No hi ha plugin
 * de tipografia: els quatre manuals fan servir un subconjunt petit (títols,
 * paràgrafs, llistes, taules, negreta, codi i línies).
 */
const markdownComponents: Components = {
  // El títol ja és a la capçalera del diàleg.
  h1: () => null,
  h2: ({ children }) => (
    <h2 className="mt-6 mb-2 border-b border-border pb-1 text-lg font-semibold text-ink">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 mb-1.5 text-base font-semibold text-ink">{children}</h3>
  ),
  p: ({ children }) => <p className="my-2 text-sm leading-relaxed text-ink">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-0.5 marker:text-primary">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary underline underline-offset-2"
    >
      {children}
    </a>
  ),
  code: ({ children }) => (
    <code className="rounded bg-soft px-1 py-0.5 font-mono text-[0.9em] text-ink">{children}</code>
  ),
  hr: () => <hr className="my-5 border-border" />,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-4 border-border-strong pl-3 text-sm text-muted">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm leading-snug">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-border bg-soft px-2 py-1 text-left font-semibold text-ink">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-border px-2 py-1 align-top text-ink">{children}</td>
  ),
};

/**
 * Manual dins de l'app, en un diàleg de pantalla completa (o fulla al mòbil).
 * El contingut arriba del bundle amb `import()`: no hi ha cap web externa.
 */
export function ManualDialog({ manual, onClose }: { manual: Manual; onClose: () => void }) {
  const [content, setContent] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    manual.loadContent().then(
      (text) => {
        if (active) {
          setContent(text);
        }
      },
      () => {
        if (active) {
          setFailed(true);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [manual]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/50 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manual-dialog-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-xl bg-white shadow-xl sm:max-h-[85vh] sm:rounded-xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id="manual-dialog-title" className="m-0 text-base font-semibold text-ink">
            {manual.label}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Tanca el manual"
            className={iconButtonClass}
          >
            <Glyph name="close" size={16} />
          </button>
        </header>
        <div className="overflow-y-auto px-4 py-3 sm:px-6">
          {failed && (
            <p className="text-sm text-alert">
              No s'ha pogut carregar el manual. Tanca'l i torna-lo a obrir.
            </p>
          )}
          {!failed && content === null && (
            <p className="text-sm text-muted">Carregant el manual…</p>
          )}
          {content !== null && (
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {content}
            </ReactMarkdown>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
