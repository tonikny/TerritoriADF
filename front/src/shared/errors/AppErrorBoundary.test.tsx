// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppErrorBoundary } from "./AppErrorBoundary";

const { reportClientError } = vi.hoisted(() => ({ reportClientError: vi.fn() }));

vi.mock("./clientErrorReporter", () => ({ reportClientError }));

function Boom(): never {
  throw new Error("boom de render");
}

describe("AppErrorBoundary", () => {
  beforeEach(() => {
    reportClientError.mockClear();
    // React imprimeix l'error pel seu compte; el test no el vol a la sortida.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ensenya l'avís i envia l'error com a boundary", () => {
    render(
      <AppErrorBoundary>
        <Boom />
      </AppErrorBoundary>,
    );

    expect(screen.getByRole("alert").textContent).toContain("error inesperat");
    expect(reportClientError).toHaveBeenCalledWith("boundary", expect.any(Error));
  });

  it("pinta els fills si no hi ha cap error", () => {
    render(
      <AppErrorBoundary>
        <p>tot bé</p>
      </AppErrorBoundary>,
    );

    expect(screen.getByText("tot bé")).toBeTruthy();
    expect(reportClientError).not.toHaveBeenCalled();
  });
});
