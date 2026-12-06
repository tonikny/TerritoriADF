// @vitest-environment jsdom
//
// El refresc mentre la secció és oberta: els blocs oberts tornen a demanar les
// seves dades cada minut i, amb el bloc plegat, no es demana res. Es prova amb
// el rellotge fals per no esperar seixanta segons de debò.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import {
  MONITORING_POLL_MS,
  useIssueEvents,
  useMonitoringAccess,
  useMonitoringIssues,
  useMonitoringOverview,
} from "./useMonitoring";

const api = vi.hoisted(() => ({
  getOverview: vi.fn(),
  getIssues: vi.fn(),
  getIssueEvents: vi.fn(),
  getAccess: vi.fn(),
  setIssueStatus: vi.fn(),
}));

vi.mock("./api", () => api);

function createClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function wrapperFor(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

/** Deixa passar el temps del rellotge fals i les promeses que se'n deriven. */
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  api.getOverview.mockResolvedValue({});
  api.getIssues.mockResolvedValue({ issues: [], open: 0 });
  api.getIssueEvents.mockResolvedValue({ events: [] });
  api.getAccess.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("refresc del monitoratge", () => {
  it("amb els blocs oberts torna a demanar tot cada minut, ni abans ni després", async () => {
    renderHook(
      () => ({
        overview: useMonitoringOverview(30, true),
        issues: useMonitoringIssues("all", true),
        events: useIssueEvents(1, true),
        access: useMonitoringAccess({ result: "fail" }, true),
      }),
      { wrapper: wrapperFor(createClient()) },
    );

    await advance(0);
    expect(api.getOverview).toHaveBeenCalledTimes(1);

    await advance(MONITORING_POLL_MS - 1_000);
    expect(api.getOverview).toHaveBeenCalledTimes(1);

    await advance(1_000);
    expect(api.getOverview).toHaveBeenCalledTimes(2);
    expect(api.getIssues).toHaveBeenCalledTimes(2);
    expect(api.getIssueEvents).toHaveBeenCalledTimes(2);
    expect(api.getAccess).toHaveBeenCalledTimes(2);
  });

  it("amb el bloc plegat no es demana res", async () => {
    renderHook(() => useMonitoringOverview(7, false), { wrapper: wrapperFor(createClient()) });

    await advance(3 * MONITORING_POLL_MS);
    expect(api.getOverview).not.toHaveBeenCalled();
  });
});
