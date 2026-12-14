// @vitest-environment jsdom
//
// El selector de creació: les dues targetes són botons nadius (ratolí i teclat)
// i Cancel·lar tanca sense triar res.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { CreationSelector } from "./CreationSelector";

afterEach(cleanup);

function setup() {
  const onSelectHidrant = vi.fn();
  const onSelectIncidencia = vi.fn();
  const onClose = vi.fn();
  render(
    <CreationSelector
      onSelectHidrant={onSelectHidrant}
      onSelectIncidencia={onSelectIncidencia}
      onClose={onClose}
    />,
  );
  return { onSelectHidrant, onSelectIncidencia, onClose };
}

describe("CreationSelector", () => {
  it("obre el formulari d'hidrant i el d'incidència", () => {
    const { onSelectHidrant, onSelectIncidencia } = setup();

    fireEvent.click(screen.getByRole("button", { name: /Nou Hidrant/ }));
    fireEvent.click(screen.getByRole("button", { name: /Incidència/ }));

    expect(onSelectHidrant).toHaveBeenCalledTimes(1);
    expect(onSelectIncidencia).toHaveBeenCalledTimes(1);
  });

  it("tanca amb Cancel·lar sense triar res", () => {
    const { onSelectHidrant, onSelectIncidencia, onClose } = setup();

    fireEvent.click(screen.getByRole("button", { name: "Cancel·lar" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectHidrant).not.toHaveBeenCalled();
    expect(onSelectIncidencia).not.toHaveBeenCalled();
  });
});
