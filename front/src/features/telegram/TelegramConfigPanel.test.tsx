// @vitest-environment jsdom
//
// Sense sessió (visitant o vista pública) la secció de Telegram no ha de sortir
// a Ajustos: no hi ha res a configurar-hi.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import { TelegramConfigPanel } from "./TelegramConfigPanel";

const setup = vi.hoisted(() => ({ user: null as { id: string } | null }));

vi.mock("./useTelegramSetup", () => ({
  useTelegramSetup: () => ({ user: setup.user }),
}));

afterEach(() => {
  cleanup();
  setup.user = null;
});

describe("TelegramConfigPanel", () => {
  it("sense sessió no pinta res, ni tan sols un avís", () => {
    const { container } = render(<TelegramConfigPanel />);

    expect(container.innerHTML).toBe("");
  });
});
