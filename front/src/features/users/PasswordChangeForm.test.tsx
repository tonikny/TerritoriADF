// @vitest-environment jsdom
//
// Canvi de la contrasenya pròpia: el camp «actual» és el que valida el backend
// i la longitud mínima ve de `/api/config`. El test comprova els tres camps,
// l'atribut de longitud mínima, l'ull que mostra el text, l'enviament i el
// bloqueig mentre es desa. La comparació de les dues contrasenyes noves es fa
// ací per poder-la lligar al camp; el hook la torna a mirar abans de l'API.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { PasswordChangeForm } from "./PasswordChangeForm";
import type { PasswordDraft } from "./useUserManagement";

function renderForm(overrides: { submitting?: boolean; draft?: PasswordDraft } = {}) {
  const props = {
    username: "278/GI/001",
    minPasswordLength: 12,
    draft: (overrides.draft ?? { current: "", next: "", repeat: "" }) as PasswordDraft,
    submitting: overrides.submitting ?? false,
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onCancel: vi.fn(),
  };
  render(<PasswordChangeForm {...props} />);
  return props;
}

function input(label: RegExp): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

function submit(): void {
  const form = screen.getByRole("button", { name: /Guardar|Guardant/ }).closest("form");
  if (!form) {
    throw new Error("El formulari no s'ha trobat");
  }
  fireEvent.submit(form);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PasswordChangeForm", () => {
  it("mostra l'usuari i tres camps de contrasenya", () => {
    renderForm();

    expect(screen.getByText("Canviar contrasenya · 278/GI/001")).toBeTruthy();
    expect(input(/Contrasenya actual/).type).toBe("password");
    expect(input(/Nova contrasenya/).type).toBe("password");
    expect(input(/Repeteix la nova contrasenya/).type).toBe("password");
  });

  it("demana al navegador la longitud mínima del backend", () => {
    renderForm();

    expect(input(/Nova contrasenya/).getAttribute("minLength")).toBe("12");
    expect(input(/Repeteix la nova contrasenya/).getAttribute("minLength")).toBe("12");
    expect(input(/Contrasenya actual/).hasAttribute("minlength")).toBe(false);
  });

  it("els tres camps són obligatoris per al navegador", () => {
    renderForm();

    expect(input(/Contrasenya actual/).required).toBe(true);
    expect(input(/Nova contrasenya/).required).toBe(true);
    expect(input(/Repeteix la nova contrasenya/).required).toBe(true);
  });

  it("l'ull mostra el text i el torna a amagar", () => {
    renderForm();

    // Un botó d'ull per camp: el primer és el de la contrasenya actual.
    const [firstEye] = screen.getAllByRole("button", { name: "Mostra la contrasenya" });
    if (!firstEye) {
      throw new Error("No s'ha trobat el botó d'ull");
    }
    fireEvent.click(firstEye);
    expect(input(/Contrasenya actual/).type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Amaga la contrasenya" }));
    expect(input(/Contrasenya actual/).type).toBe("password");
  });

  it("passa cada camp al formulari", () => {
    const { onChange } = renderForm();

    fireEvent.change(input(/Contrasenya actual/), { target: { value: "vella" } });
    fireEvent.change(input(/Nova contrasenya/), { target: { value: "nova-segura-1" } });
    fireEvent.change(input(/Repeteix la nova contrasenya/), {
      target: { value: "nova-segura-1" },
    });

    expect(onChange).toHaveBeenNthCalledWith(1, { current: "vella" });
    expect(onChange).toHaveBeenNthCalledWith(2, { next: "nova-segura-1" });
    expect(onChange).toHaveBeenNthCalledWith(3, { repeat: "nova-segura-1" });
  });

  it("lliga l'error al camp i hi porta el focus", () => {
    const { onSubmit } = renderForm({
      draft: { current: "vella-segura", next: "nova-segura-1", repeat: "una-altra-12" },
    });

    submit();

    const repeat = input(/Repeteix la nova contrasenya/);
    expect(repeat.getAttribute("aria-invalid")).toBe("true");
    const describedBy = repeat.getAttribute("aria-describedby");
    expect(describedBy).toBe("repeat-password-error");
    expect(document.getElementById(describedBy ?? "")?.textContent).toContain(
      "Les contrasenyes noves no coincideixen.",
    );
    expect(document.activeElement).toBe(repeat);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("demana la longitud mínima abans d'enviar", () => {
    renderForm({ draft: { current: "vella", next: "curta", repeat: "curta" } });

    submit();

    expect(input(/Nova contrasenya/).getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/almenys 12 caràcters/)).toBeTruthy();
  });

  it("envia el formulari i, mentre desa, bloqueja el botó", () => {
    const { onSubmit } = renderForm({
      draft: { current: "vella-segura", next: "nova-segura-1", repeat: "nova-segura-1" },
    });

    submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    cleanup();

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
