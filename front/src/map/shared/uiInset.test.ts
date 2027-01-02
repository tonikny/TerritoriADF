// @vitest-environment jsdom
//
// Avis quan es tanca el bottomsheet: el MapLibre atura la correcció de l'ancoratge.
import { afterEach, describe, expect, it, vi } from "vitest";

import { onBottomSheetClosed } from "./uiInset";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function sheet(state: "open" | "closed"): HTMLDivElement {
  const element = document.createElement("div");
  element.setAttribute("data-bottom-sheet", state);
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("onBottomSheetClosed", () => {
  it("avisa quan el full obert passa a tancat", async () => {
    const element = sheet("open");
    const onClosed = vi.fn();
    const stop = onBottomSheetClosed(onClosed);
    element.setAttribute("data-bottom-sheet", "closed");
    await flush();
    expect(onClosed).toHaveBeenCalledTimes(1);
    stop();
  });

  it("avisa quan el full obert desapareix en canviar de node", async () => {
    const element = sheet("open");
    const onClosed = vi.fn();
    const stop = onBottomSheetClosed(onClosed);
    element.remove();
    await flush();
    expect(onClosed).toHaveBeenCalledTimes(1);
    stop();
  });

  it("no avisa si el full ja era tancat", async () => {
    const element = sheet("closed");
    const onClosed = vi.fn();
    const stop = onBottomSheetClosed(onClosed);
    element.setAttribute("data-bottom-sheet", "closed");
    await flush();
    expect(onClosed).not.toHaveBeenCalled();
    stop();
  });
});
