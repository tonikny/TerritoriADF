import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { useFocusTrap } from "@/hooks/useFocusTrap";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { Glyph } from "@/shared/ui/Glyphs";
import { iconButtonClass } from "@/styles/uiStyles";
import { parseManual, type Manual } from "@/utils/manuals";

/**
 * Estils dels elements que produeix el Markdown del manual. No hi ha plugin de
 * tipografia: el manual fa servir un subconjunt petit (títols, paràgrafs,
 * llistes, taules, negreta, codi i línies).
 */
function createMarkdownComponents(onAnchor: (id: string) => void): Components {
  return {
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
    a: ({ children, href }) => {
      const internal = href?.startsWith("#") ?? false;
      return (
        <a
          href={href}
          target={internal ? undefined : "_blank"}
          rel={internal ? undefined : "noopener noreferrer"}
          onClick={
            internal
              ? (event) => {
                  event.preventDefault();
                  onAnchor(href!.slice(1));
                }
              : undefined
          }
          className="text-primary underline underline-offset-2"
        >
          {children}
        </a>
      );
    },
    code: ({ children }) => (
      <code className="rounded bg-soft px-1 py-0.5 font-mono text-[0.9em] text-ink">
        {children}
      </code>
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
}

function ManualMarkdown({
  markdown,
  onAnchor,
}: {
  markdown: string;
  onAnchor: (id: string) => void;
}) {
  const components = useMemo(() => createMarkdownComponents(onAnchor), [onAnchor]);
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {markdown}
    </ReactMarkdown>
  );
}

/** Separador de grup: separa la consulta del treball de camp. */
function GroupDivider({ label }: { label: string }) {
  return (
    <div className="my-3 flex items-center gap-2">
      <span className="text-[0.75rem] font-bold text-muted">{label}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/**
 * Manual dins de l'app, en un diàleg de pantalla completa (o fulla al mòbil).
 * El contingut arriba del bundle amb `import()`. Les seccions es mostren
 * plegades i segons el rol; els enllaços interns obren la secció de destí.
 */
export function ManualDialog({ manual, onClose }: { manual: Manual; onClose: () => void }) {
  const { label, role, loadContent } = manual;
  const [content, setContent] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());
  const dialogRef = useRef<HTMLDivElement>(null);

  // V8-06: el focus entra al diàleg, `Tab` no en surt, `Escape` el tanca i en
  // marxar torna a qui el tenia.
  useFocusTrap(dialogRef, { onEscape: onClose });

  useEffect(() => {
    let active = true;
    loadContent().then(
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
  }, [loadContent]);

  // El document de sota no ha de fer scroll mentre el diàleg és obert.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const parsed = useMemo(
    () => (content === null ? null : parseManual(content, role)),
    [content, role],
  );

  const openSection = useCallback((id: string) => {
    setOpenIds((previous) => {
      if (previous.has(id)) {
        return previous;
      }
      const next = new Set(previous);
      next.add(id);
      return next;
    });
    window.setTimeout(() => {
      const target = document.getElementById(id);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
      target?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    }, 0);
  }, []);

  const toggleSection = useCallback((id: string) => {
    setOpenIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  return createPortal(
    <div
      role="presentation"
      className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/50 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="manual-dialog-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-xl bg-white shadow-xl sm:max-h-[85vh] sm:rounded-xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id="manual-dialog-title" className="m-0 text-base font-semibold text-ink">
            {label}
          </h2>
          <button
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
            <p role="alert" className="text-sm text-alert">
              No s'ha pogut carregar el manual. Tanca'l i torna-lo a obrir.
            </p>
          )}
          {!failed && content === null && (
            <p className="text-sm text-muted">Carregant el manual…</p>
          )}
          {parsed && (
            <>
              <ManualMarkdown markdown={parsed.intro} onAnchor={openSection} />
              {parsed.sections.length > 0 && (
                <CollapsibleSection title="Contingut">
                  <ul className="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-1 p-0 sm:grid-cols-2">
                    {parsed.sections.map((section) => (
                      <li key={section.id} className="m-0">
                        <a
                          href={`#${section.id}`}
                          onClick={(event) => {
                            event.preventDefault();
                            openSection(section.id);
                          }}
                          className="text-sm text-primary underline underline-offset-2"
                        >
                          {section.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </CollapsibleSection>
              )}
              {parsed.sections.map((section, index) => {
                const roleBox = section.minRole === "coordinador" || section.minRole === "admin";
                const roleLabel = section.minRole === "admin" ? "Administradors" : "Coordinadors";
                const roleBoxTone =
                  section.minRole === "admin"
                    ? "border-admin-border bg-admin-soft"
                    : "border-coord-border bg-coord-soft";
                const showPublicDivider = index === 0 && section.minRole === "public";
                const showWorkDivider =
                  section.minRole === "voluntari" &&
                  parsed.sections
                    .slice(0, index)
                    .every((previous) => previous.minRole === "public");
                const content = (
                  <CollapsibleSection
                    title={section.title}
                    open={openIds.has(section.id)}
                    onToggle={() => toggleSection(section.id)}
                  >
                    <ManualMarkdown markdown={section.body} onAnchor={openSection} />
                  </CollapsibleSection>
                );
                return (
                  <div key={section.id}>
                    {showPublicDivider && <GroupDivider label="Consulta" />}
                    {showWorkDivider && <GroupDivider label="Treball de camp" />}
                    {roleBox ? (
                      <div
                        id={section.id}
                        className={`mb-3 scroll-mt-3 rounded-lg border px-2 pb-2 pt-1 ${roleBoxTone}`}
                      >
                        <div className="mb-0.5 px-1 text-[0.75rem] font-bold text-muted">
                          {roleLabel}
                        </div>
                        <div className="[&>div]:mb-0">{content}</div>
                      </div>
                    ) : (
                      <div id={section.id} className="scroll-mt-3">
                        {content}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
