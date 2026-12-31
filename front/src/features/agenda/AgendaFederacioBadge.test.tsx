// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import { todayKeyOf } from "@/utils/agenda/calendar";
import { AgendaEventDetail } from "./AgendaEventDetail";
import { AgendaList } from "./AgendaList";
import { AgendaMonthGrid } from "./AgendaMonthGrid";
import { AgendaWeekGrid } from "./AgendaWeekGrid";

const today = todayKeyOf();

function event(overrides: Partial<AgendaEvent> = {}): AgendaEvent {
  return {
    id: "e1",
    adf_id: 278,
    federation_id: null,
    titol: "Formació d'hidrants",
    descripcio: null,
    tipus: "formacio",
    inici: `${today}T09:00:00.000Z`,
    fi: `${today}T11:00:00.000Z`,
    tot_el_dia: false,
    lloc: null,
    visibilitat: "ADF_PRIVADA",
    recordatori_minuts: null,
    creat_per: "u1",
    creat_at: "2026-01-01T00:00:00.000Z",
    actualitzat_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const federationEvent = event({
  id: "e-fed",
  titol: "Trobada de federació",
  visibilitat: "FEDERACIO",
  federation_id: 1,
});

const onSelect = () => undefined;
const noop = () => undefined;

afterEach(() => {
  cleanup();
});

describe("badge Federació a l'agenda", () => {
  it("surt a la llista i a la vista setmanal només per als esdeveniments de federació", () => {
    render(
      <AgendaList
        events={[federationEvent, event()]}
        emptyText="Cap activitat."
        onSelect={onSelect}
      />,
    );
    expect(screen.getAllByText("Federació")).toHaveLength(1);

    cleanup();
    render(
      <AgendaWeekGrid days={[today]} events={[federationEvent, event()]} onSelect={onSelect} />,
    );
    expect(screen.getAllByText("Federació")).toHaveLength(1);
  });

  it("marca el de federació al calendari mensual amb un indicador i nom accessible", () => {
    render(
      <AgendaMonthGrid
        days={[today]}
        events={[federationEvent, event()]}
        anchorKey={today}
        onSelect={onSelect}
      />,
    );

    const fedButton = screen.getByRole("button", { name: /Trobada de federació/ });
    expect(fedButton.getAttribute("title")).toBe("Trobada de federació · Federació");
    expect(fedButton.querySelector(".sr-only")?.textContent).toBe("Federació");
    expect(fedButton.className).toContain("ring-primary/40");
    const otherButton = screen.getByRole("button", { name: /Formació d'hidrants/ });
    expect(otherButton.getAttribute("title")).toBe("Formació d'hidrants");
    expect(otherButton.className).not.toContain("ring-primary/40");
  });

  it("surt a la fitxa de l'esdeveniment de federació", () => {
    const { rerender } = render(
      <AgendaEventDetail
        event={federationEvent}
        canEdit={false}
        sharedBy={null}
        onBack={noop}
        onEdit={noop}
        onDelete={async () => undefined}
      />,
    );
    expect(screen.getByText("Federació")).toBeTruthy();

    rerender(
      <AgendaEventDetail
        event={event()}
        canEdit={false}
        sharedBy={null}
        onBack={noop}
        onEdit={noop}
        onDelete={async () => undefined}
      />,
    );
    expect(screen.queryByText("Federació")).toBeNull();
  });
});
