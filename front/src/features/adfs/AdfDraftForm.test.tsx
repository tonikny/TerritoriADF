// @vitest-environment jsdom
//
// Alta i edició d'ADF: el formulari decideix el número (fix a l'edició), filtra
// el que s'escriu i bloqueja el botó mentre es desa. És la porta d'entrada de
// tota l'operació territorial, i fins ara no l'executava cap test.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { AdfDraftForm } from "./AdfDraftForm";
import type { AdfDraft } from "./adfDraft";

const DRAFT: AdfDraft = { numero: "278", nom: "Berguedà", relations: "R345695" };

function renderForm(overrides: Partial<Parameters<typeof AdfDraftForm>[0]> = {}) {
  const props = {
    mode: "create" as const,
    draft: { numero: "", nom: "", relations: "" },
    submitting: false,
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<AdfDraftForm {...props} />);
  return props;
}

function submit(): void {
  const form = screen.getByRole("button", { name: /Crear|Guardar/ }).closest("form");
  if (!form) {
    throw new Error("El formulari no s'ha trobat");
  }
  fireEvent.submit(form);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AdfDraftForm", () => {
  it("a l'alta, escriu els camps, els passa al formulari i envia", () => {
    const { onChange } = renderForm();

    expect(screen.getByText("Nova ADF")).toBeTruthy();
    expect((screen.getByLabelText(/Número d'ADF/) as HTMLInputElement).value).toBe("");
    fireEvent.change(screen.getByLabelText(/Número d'ADF/), { target: { value: "27" } });
    fireEvent.change(screen.getByLabelText(/^Nom:/), { target: { value: "Solsonès" } });
    fireEvent.change(screen.getByLabelText(/Relacions OSM/), {
      target: { value: "R1, R2" },
    });

    expect(onChange).toHaveBeenCalledWith({ nom: "Solsonès" });
    expect(onChange).toHaveBeenCalledWith({ relations: "R1, R2" });
  });

  it("envia quan els camps són vàlids", () => {
    const { onSubmit } = renderForm({ draft: DRAFT });

    submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("lliga l'error al camp buit i hi porta el focus", () => {
    const { onSubmit } = renderForm({ draft: { numero: "278", nom: "  ", relations: "R1" } });

    submit();

    const nom = screen.getByLabelText(/^Nom:/);
    expect(nom.getAttribute("aria-invalid")).toBe("true");
    const describedBy = nom.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toContain("obligatori");
    expect(document.activeElement).toBe(nom);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("només accepta tres xifres al número", () => {
    const { onChange } = renderForm();

    fireEvent.change(screen.getByLabelText(/Número d'ADF/), {
      target: { value: "a1b234" },
    });

    expect(onChange).toHaveBeenCalledWith({ numero: "123" });
  });

  it("a l'edició, el número queda fix i el botó diu Guardar", () => {
    renderForm({ mode: "edit", draft: DRAFT });

    const numero = screen.getByLabelText(/Número d'ADF/) as HTMLInputElement;
    expect(numero.value).toBe("278");
    expect(numero.disabled).toBe(true);
    expect(screen.getByText(/Modificar/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy();
  });

  it("a l'edició, el formulari també s'envia", () => {
    const { onSubmit } = renderForm({ mode: "edit", draft: DRAFT });

    submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("mentre es desa, bloqueja el botó i ho diu", () => {
    renderForm({ submitting: true });

    const button = screen.getByRole("button", { name: "Guardant..." }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it("Cancel·la no envia res", () => {
    const { onSubmit, onCancel } = renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Cancel·la" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
