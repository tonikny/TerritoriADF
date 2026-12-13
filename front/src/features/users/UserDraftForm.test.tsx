// @vitest-environment jsdom
//
// Alta i edició d'usuari: és l'únic lloc on es decideix l'`username`
// (`278/001` o `278/GI/001`) i el rol que rep la persona. El test comprova el
// filtre del número, el prefix del GI, el canvi de rol, el bloqueig mentre es
// desa i que Cancel·la no enviï el formulari. El número és el camp que el
// backend valida: si el filtre del client falla, l'alta falla a la xarxa.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { UserDraftForm } from "./UserDraftForm";
import type { UserDraft } from "./useUserManagement";

const ROLES = ["coordinador", "voluntari"];

function renderForm(
  overrides: {
    draft?: UserDraft;
    submitting?: boolean;
    footnote?: string;
    submitLabel?: string;
  } = {},
) {
  const props = {
    title: "Nou usuari · 278/Berguedà",
    adfId: 278,
    draft: { numero: "", gi: false, role: "voluntari" } as UserDraft,
    roles: ROLES,
    submitting: false,
    submitLabel: "Crear",
    className: "border",
    ...(overrides.footnote === undefined ? {} : { footnote: overrides.footnote }),
    ...(overrides.draft === undefined ? {} : { draft: overrides.draft }),
    ...(overrides.submitting === undefined ? {} : { submitting: overrides.submitting }),
    ...(overrides.submitLabel === undefined ? {} : { submitLabel: overrides.submitLabel }),
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onCancel: vi.fn(),
  };
  render(<UserDraftForm {...props} />);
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

describe("UserDraftForm", () => {
  it("mostra el títol, el prefix de l'ADF i el peu opcional", () => {
    renderForm({ footnote: "L'usuari rebrà un enllaç d'accés d'un sol ús." });

    expect(screen.getByText("Nou usuari · 278/Berguedà")).toBeTruthy();
    expect(screen.getByText("278/")).toBeTruthy();
    expect(screen.getByText(/enllaç d'accés d'un sol ús/)).toBeTruthy();
  });

  it("el prefix passa a GI quan es marca la casella", () => {
    renderForm();
    expect(screen.getByText("278/")).toBeTruthy();
    cleanup();

    renderForm({ draft: { numero: "001", gi: true, role: "voluntari" } });

    expect(screen.getByText("278/GI/")).toBeTruthy();
    expect((screen.getByLabelText(/Grup d'Intervenció/) as HTMLInputElement).checked).toBe(true);
  });

  it("el número només accepta tres xifres", () => {
    const { onChange } = renderForm();

    fireEvent.change(screen.getByPlaceholderText("---"), { target: { value: "a1b234" } });

    expect(onChange).toHaveBeenCalledWith({ numero: "123" });
  });

  it("canvia el rol amb el selector", () => {
    const { onChange } = renderForm();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "coordinador" } });

    expect(onChange).toHaveBeenCalledWith({ role: "coordinador" });
  });

  it("demana les tres xifres amb l'error lligat al camp", () => {
    const { onSubmit } = renderForm({ draft: { numero: "", gi: false, role: "voluntari" } });

    submit();

    const numero = screen.getByPlaceholderText("---");
    expect(numero.getAttribute("aria-invalid")).toBe("true");
    const describedBy = numero.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toContain("tres xifres");
    expect(document.activeElement).toBe(numero);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("envia el formulari i, mentre desa, bloqueja el botó", () => {
    const { onSubmit } = renderForm({ draft: { numero: "001", gi: false, role: "voluntari" } });

    submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    cleanup();

    renderForm({ submitting: true, submitLabel: "Guardar" });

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
