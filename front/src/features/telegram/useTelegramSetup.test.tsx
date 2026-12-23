// @vitest-environment jsdom
//
// Refresc de l'estat de Telegram: qui el configura (admin o coordinador) el
// refresca sol mentre el panell és obert; la resta de membres el llegeixen una
// vegada i prou.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { SessionUser } from "@territoriadf/contracts/users";

import { useTelegramSetup } from "./useTelegramSetup";

const auth = vi.hoisted(() => ({ user: null as SessionUser | null }));
const adf = vi.hoisted(() => ({
  activeAdf: { id: 278, nom: "ADF 278" } as { id: number; nom: string } | null,
}));
const api = vi.hoisted(() => ({
  getTelegramStatus: vi.fn(),
  registerTelegramBot: vi.fn(),
  createTelegramLink: vi.fn(),
  sendTelegramTest: vi.fn(),
  deleteTelegram: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/contexts/AdfContext", () => ({ useAdf: () => ({ activeAdf: adf.activeAdf }) }));
vi.mock("./api", () => api);
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

/** Interval de refresc de `useTelegram.ts`. */
const POLL_MS = 10_000;

const VOLUNTARI: SessionUser = {
  id: "v1",
  username: "278/002",
  adf_id: 278,
  role: "voluntari",
  federation_id: null,
  federation_nom: null,
  federation_role: null,
  permissions: ["create_hydrant"],
  mqtt_enabled: false,
};

const ADMIN: SessionUser = {
  id: "a1",
  username: "admin",
  adf_id: null,
  role: "admin",
  federation_id: null,
  federation_nom: null,
  federation_role: null,
  permissions: ["manage_telegram"],
  mqtt_enabled: false,
};

function wrapperFor() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

/** Obre el panell i el marca visible, que és quan la consulta s'activa. */
function openPanel(result: { current: ReturnType<typeof useTelegramSetup> }) {
  act(() => {
    result.current.toggleOpen();
    result.current.setVisible(true);
  });
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  auth.user = null;
  adf.activeAdf = { id: 278, nom: "ADF 278" };
  api.getTelegramStatus.mockResolvedValue({ status: "CONFIGURAT", group_name: "Grup ADF" });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("refresc de l'estat de Telegram", () => {
  it("el voluntari fa una sola crida i no refresca sol", async () => {
    auth.user = VOLUNTARI;
    const { result } = renderHook(() => useTelegramSetup(), { wrapper: wrapperFor() });

    openPanel(result);
    await vi.waitFor(() => expect(api.getTelegramStatus).toHaveBeenCalledTimes(1));

    await advance(POLL_MS * 3);
    expect(api.getTelegramStatus).toHaveBeenCalledTimes(1);
  });

  it("l'admin refresca mentre el panell és obert", async () => {
    auth.user = ADMIN;
    const { result } = renderHook(() => useTelegramSetup(), { wrapper: wrapperFor() });

    openPanel(result);
    await vi.waitFor(() => expect(api.getTelegramStatus).toHaveBeenCalledTimes(1));

    await advance(POLL_MS);
    await vi.waitFor(() => expect(api.getTelegramStatus).toHaveBeenCalledTimes(2));
  });
});
