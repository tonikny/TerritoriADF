import { describe, expect, it, vi } from "vitest";

import type { AgendaEvent } from "@territoriadf/contracts/agenda";
import {
  addDays,
  addMonths,
  agendaVisibilityOptions,
  allDayRangeIso,
  eventsOnDay,
  formatDateKey,
  formatEventWhen,
  formatInstant,
  formatMonth,
  formatRecordatori,
  formatWeek,
  localDateTimeToIso,
  parseDateInput,
  parseDayKey,
  todayKeyOf,
  weekGrid,
  weekRangeIso,
  monthGrid,
  monthRangeIso,
  toDateInput,
  toDateTimeInput,
  upcomingRangeIso,
} from "./calendar";

function eventAt(inici: string, fi: string, extra: Partial<AgendaEvent> = {}): AgendaEvent {
  return {
    id: "e1",
    adf_id: 278,
    federation_id: null,
    titol: "Guàrdia",
    descripcio: null,
    tipus: "guardia",
    inici,
    fi,
    tot_el_dia: false,
    lloc: null,
    visibilitat: "ADF_PRIVADA",
    recordatori_minuts: null,
    assistents: [],
    creat_per: null,
    creat_at: "2026-12-01T00:00:00.000Z",
    actualitzat_at: "2026-12-01T00:00:00.000Z",
    ...extra,
  };
}

describe("calendar", () => {
  it("la graella del mes té 42 dies i comença pel dilluns", () => {
    const days = monthGrid("2026-12-01");

    expect(days).toHaveLength(42);
    expect(days[0]).toBe("2026-11-30");
    expect(days[41]).toBe("2027-01-10");
    expect(new Date(`${days[0]}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(monthGrid("2026-11-01")[0]).toBe("2026-10-26");
  });

  it("tracta els components que falten d'una data com el primer dia", () => {
    expect(parseDayKey("2026-12")).toEqual({ year: 2026, month: 12, day: 1 });
    expect(parseDayKey("2026")).toEqual({ year: 2026, month: 1, day: 1 });
  });

  it("avui surt del rellotge quan no es passa cap data", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T23:30:00.000Z"));
    try {
      expect(todayKeyOf()).toBe("2026-12-17");
    } finally {
      vi.useRealTimers();
    }
  });

  it("canvia de mes sense perdre el dia 1", () => {
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("el rang del mes és la mitjanit de Madrid del primer i l'últim dia", () => {
    const range = monthRangeIso("2026-12-01");

    expect(range.from).toBe("2026-11-29T23:00:00.000Z");
    expect(range.to).toBe("2027-01-10T22:59:59.999Z");
  });

  it("les properes activitats cobreixen 60 dies amb l'horari d'estiu", () => {
    const range = upcomingRangeIso(new Date("2026-07-01T10:00:00.000Z"));

    expect(range.from).toBe("2026-06-30T22:00:00.000Z");
    expect(range.to).toBe("2026-08-30T21:59:59.999Z");
  });

  it("converteix hora local de Madrid a UTC i en torna el valor del formulari", () => {
    expect(localDateTimeToIso("2026-12-16T09:30")).toBe("2026-12-16T08:30:00.000Z");
    expect(localDateTimeToIso("2026-07-16T09:30")).toBe("2026-07-16T07:30:00.000Z");
    expect(localDateTimeToIso("no és una data")).toBeNull();

    expect(toDateTimeInput("2026-12-16T08:30:00.000Z")).toBe("2026-12-16T09:30");
    expect(toDateInput("2026-12-16T08:30:00.000Z")).toBe("2026-12-16");
  });

  it("un dia complet va de mitjanit a l'últim mil·lisegon del dia local", () => {
    expect(allDayRangeIso("2026-12-16", "2026-12-17")).toEqual({
      from: "2026-12-15T23:00:00.000Z",
      to: "2026-12-17T22:59:59.999Z",
    });
  });

  it("reparteix els esdeveniments pels dies locals que toquen, en ordre d'inici", () => {
    const event = eventAt("2026-12-16T09:00:00.000Z", "2026-12-16T12:00:00.000Z");
    const later = eventAt("2026-12-16T14:00:00.000Z", "2026-12-16T16:00:00.000Z", {
      id: "e2",
    });

    expect(eventsOnDay([event], "2026-12-16")).toHaveLength(1);
    expect(eventsOnDay([event], "2026-12-17")).toHaveLength(0);
    expect(eventsOnDay([later, event], "2026-12-16").map((item) => item.id)).toEqual(["e1", "e2"]);
    expect(formatEventWhen(event)).toContain("10:00–13:00");
  });

  it("formata el mes sense el dia, per al selector de la vista mensual", () => {
    expect(formatMonth("2026-12-01")).toBe("desembre");
    expect(formatMonth("2027-01-15")).toBe("gener");
  });

  it("formata la data límit d'una tasca en dia local", () => {
    expect(formatDateKey("2026-12-20")).toBe("20 de desembre");
  });

  it("formata l'instant en què es va fer una tasca en hora local", () => {
    const text = formatInstant("2026-12-20T09:30:00.000Z");
    expect(text).toContain("20");
    expect(text).toContain("10:30");
  });

  it("la setmana va de dilluns a diumenge i el seu rang en cobreix tots els dies", () => {
    const days = weekGrid("2026-12-16");
    expect(days).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(weekGrid("2026-12-20")[0]).toBe("2026-12-14");
    expect(weekRangeIso("2026-12-16")).toEqual({
      from: "2026-12-13T23:00:00.000Z",
      to: "2026-12-20T22:59:59.999Z",
    });
    expect(formatWeek("2026-12-16")).toBe("14 – 20 de desembre");
    expect(formatWeek("2026-12-30")).toBe("28 de des. – 3 de gen.");
  });

  it("ofereix les visibilitats segons el que pot gestionar qui obre el formulari", () => {
    expect(agendaVisibilityOptions(true, false).map((option) => option.value)).toEqual([
      "ADF_PRIVADA",
      "TOTES_ADFS",
    ]);
    expect(agendaVisibilityOptions(false, true)).toEqual([
      { value: "FEDERACIO", label: "Tota la federació" },
    ]);
    expect(agendaVisibilityOptions(true, true).map((option) => option.value)).toEqual([
      "ADF_PRIVADA",
      "TOTES_ADFS",
      "FEDERACIO",
    ]);
  });

  it("formata els esdeveniments de dia complet sense hora", () => {
    const allDay = allDayRangeIso("2026-12-16", "2026-12-16");
    expect(
      formatEventWhen({
        inici: allDay.from,
        fi: allDay.to,
        tot_el_dia: true,
      }),
    ).toBe("16 de desembre");

    const multiDay = allDayRangeIso("2026-12-16", "2026-12-17");
    expect(
      formatEventWhen({
        inici: multiDay.from,
        fi: multiDay.to,
        tot_el_dia: true,
      }),
    ).toBe("16 de desembre – 17 de desembre");
  });

  it("formata els esdeveniments amb hora que passen de dia", () => {
    const when = formatEventWhen(eventAt("2026-12-16T22:30:00.000Z", "2026-12-17T01:00:00.000Z"));

    expect(when).toContain("16 de des.");
    expect(when).toContain("17 de des.");
    expect(when).toContain("23:30");
    expect(when).toContain("02:00");
  });

  it("accepta només dates `YYYY-MM-DD` als camps de data", () => {
    expect(parseDateInput("2026-12-16")).toBe("2026-12-16");
    expect(parseDateInput("16/12/2026")).toBeNull();
  });

  it("mostra l'etiqueta del recordatori conegut o els minuts si no ho és", () => {
    expect(formatRecordatori(null)).toBe("Cap");
    expect(formatRecordatori(1440)).toBe("1 dia abans");
    expect(formatRecordatori(45)).toBe("45 minuts abans");
  });
});
