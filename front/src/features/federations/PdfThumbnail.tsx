import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";

const WIDTH = 96;
const HEIGHT = 64;
const TILE_CLASS = "block h-16 w-24 shrink-0 rounded border border-border bg-soft";

/** Miniatura de la primera pàgina d'un PDF, pintada amb PDF.js en un canvas. */
export function PdfThumbnail({ url, filename }: { url: string; filename: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    let cancelled = false;
    let renderTask: RenderTask | undefined;
    let loadingTask: PDFDocumentLoadingTask | undefined;

    const release = () => {
      const current = loadingTask;
      loadingTask = undefined;
      void current?.destroy();
    };

    void (async () => {
      try {
        const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        GlobalWorkerOptions.workerSrc = worker.default;
        loadingTask = getDocument({ url });
        const doc = await loadingTask.promise;
        if (cancelled) {
          return;
        }
        const page = await doc.getPage(1);
        const ratio = window.devicePixelRatio || 1;
        const base = page.getViewport({ scale: 1 });
        const scale = Math.max(WIDTH / base.width, HEIGHT / base.height) * ratio;
        canvas.width = Math.round(WIDTH * ratio);
        canvas.height = Math.round(HEIGHT * ratio);
        const context = canvas.getContext("2d");
        if (!context) {
          return;
        }
        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport: page.getViewport({ scale }),
        });
        await renderTask.promise;
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      } finally {
        release();
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      release();
    };
  }, [url]);

  if (failed) {
    return (
      <span
        role="img"
        aria-label={filename}
        className={`${TILE_CLASS} flex items-center justify-center text-xs font-semibold text-muted`}
      >
        PDF
      </span>
    );
  }
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={filename}
      className={`${TILE_CLASS} pointer-events-none`}
    />
  );
}
