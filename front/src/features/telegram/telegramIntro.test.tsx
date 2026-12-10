// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { telegramIntro, type TelegramIntroState } from "./telegramIntro";

const base: TelegramIntroState = {
  canManage: false,
  canRead: true,
  configured: false,
  status: "NO_CONFIGURAT",
  groupName: null,
};

/** El text pla d'un estat; les proves del nom del grup miren el `<strong>`. */
function textOf(state: TelegramIntroState): string {
  return render(<>{telegramIntro(state)}</>).container.textContent ?? "";
}

function groupOf(state: TelegramIntroState): string {
  const strong = render(<>{telegramIntro(state)}</>).container.querySelector("strong");
  return strong?.textContent ?? "";
}

describe("telegramIntro", () => {
  it("amb permís de gestió manté els textos de l'assistent", () => {
    expect(textOf({ ...base, canManage: true })).toContain("Quatre passos i llest");
    expect(textOf({ ...base, canManage: true, status: "TOKEN_INVALID" })).toContain(
      "no es pot desxifrar",
    );
    expect(
      textOf({
        ...base,
        canManage: true,
        configured: true,
        status: "CONFIGURAT",
        groupName: "Grup ADF",
      }),
    ).toBe("Telegram està configurat per enviar notificacions de l'app al grup «Grup ADF».");
  });

  it("posa el nom del grup en negreta i entre cometes", () => {
    const state = {
      ...base,
      configured: true,
      status: "CONFIGURAT",
      groupName: "Grup ADF",
    };

    expect(groupOf(state)).toBe("«Grup ADF»");
    expect(groupOf({ ...state, canManage: true })).toBe("«Grup ADF»");
  });

  it("el voluntari veu el nom del grup quan està configurat", () => {
    const text = textOf({
      ...base,
      configured: true,
      status: "CONFIGURAT",
      groupName: "Grup ADF",
    });

    expect(text).toContain("al grup «Grup ADF»");
    expect(text).toContain("Les configura un coordinador");
  });

  it("ofereix l'enllaç per entrar al grup quan n'hi ha", () => {
    const { container } = render(
      <>
        {telegramIntro({
          ...base,
          configured: true,
          status: "CONFIGURAT",
          groupName: "Grup ADF",
          inviteLink: "https://t.me/+abc",
        })}
      </>,
    );

    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("https://t.me/+abc");
    expect(link?.textContent).toBe("Entra al grup de Telegram");
  });

  it("sense enllaç, el voluntari sap a qui demanar-lo", () => {
    const text = textOf({
      ...base,
      configured: true,
      status: "CONFIGURAT",
      groupName: "Grup ADF",
    });

    expect(text).toContain("demana a un coordinador de la teva ADF que t'hi afegeixi");
  });

  it("el voluntari sap que encara no hi ha Telegram", () => {
    expect(textOf(base)).toContain("encara no té Telegram connectat");
    expect(textOf({ ...base, status: null })).toContain("encara no té Telegram connectat");
    expect(textOf({ ...base, status: "GRUP_PENDENT" })).toContain(
      "encara no està acabat de configurar",
    );
  });

  it("fora de la seva ADF no veu la configuració", () => {
    expect(textOf({ ...base, canRead: false })).toContain("Només els membres de l'ADF");
  });
});
