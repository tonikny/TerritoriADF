// @vitest-environment jsdom
//
// Formularis crítics d'escriptura: editar un hidrant i esborrar-lo. Es munta
// `NodeInfo` amb el hook real (`useHidrantActions`) i només es mockeja la
// frontera de xarxa, així que el test recorre el camí sencer formulari → hook →
// `updateHidrant`/`deleteHidrant`, que és on un error es converteix en dades
// dolentes a la BD.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { HidrantFeature } from "@territoriadf/contracts/hidrants";

import type { HidrantUpdateInput } from "./api";
import { NodeInfo } from "./NodeInfo";

const api = vi.hoisted(() => ({
  updateHidrant: vi.fn<(id: string, adfId: number, input: HidrantUpdateInput) => Promise<void>>(),
  deleteHidrant: vi.fn<(id: string, adfId: number) => Promise<void>>(),
}));

vi.mock("./api", () => api);

const notifications = vi.hoisted(() => ({ sendToTelegram: vi.fn() }));
vi.mock("@/shared/api/notifications", () => notifications);

const adfState = vi.hoisted(() => ({
  activeAdf: { id: 278, nom: "ADF 278" } as { id: number; nom: string } | null,
}));
vi.mock("@/contexts/AdfContext", () => ({
  useAdf: () => ({ activeAdf: adfState.activeAdf }),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "u1",
      username: "278/GI/001",
      adf_id: 278,
      role: "coordinador",
      mqtt_enabled: false,
      permissions: ["create_hydrant", "edit_hydrant", "delete_hydrant", "view_own_adf_positions"],
    },
  }),
}));

vi.mock("@/hooks/usePreventLeave", () => ({ usePreventLeave: vi.fn() }));

vi.mock("@/contexts/AppConfigContext", () => ({
  useAppConfig: () => ({ maxHidrantMoveMeters: 20, minPasswordLength: 8, rolePermissions: null }),
}));

vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const FEATURE: HidrantFeature = {
  type: "Feature",
  id: "h1",
  geometry: { type: "Point", coordinates: [1.8, 42.1] },
  properties: {
    id: "h1",
    osm_id: null,
    osm_tags: {},
    ui_fields: {
      type: "pillar",
      position: "lane",
      couplings: "2",
      diameters: "45;70",
      pressure: "5",
      street: "Carrer Major",
      num: "3",
      barri: "Centre",
      estat: "Operatiu",
      surveyDate: "2026-01-01",
    },
    service_tags: { observacions: "Clau al veí" },
    sync_status: "SYNCED",
    sync_error: null,
    synced_at: null,
    remote_osm_tags: null,
    remote_lat: null,
    remote_lon: null,
    updated_at: null,
  },
};

/** El formulari d'edició ja obert: `editing` viu fora de `NodeInfo`. */
function Harness() {
  const [editing, setEditing] = useState(true);
  return <NodeInfo feature={FEATURE} canEdit editing={editing} setEditing={setEditing} />;
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("HidrantEditForm", () => {
  it("desa els camps editats amb updateHidrant i l'ADF activa", async () => {
    api.updateHidrant.mockResolvedValue(undefined);
    notifications.sendToTelegram.mockResolvedValue(undefined);
    renderForm();

    // L'avís de l'arrossegament porta el límit que publica `/api/config`.
    expect(screen.getByText(/corregir la posició del hidrant \(fins a 20 m\)/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Carrer/), { target: { value: "Carrer Nou" } });
    fireEvent.change(screen.getByLabelText(/Observacions/), { target: { value: "Clau nova" } });
    fireEvent.click(screen.getByText("Guardar"));

    await waitFor(() => expect(api.updateHidrant).toHaveBeenCalledTimes(1));

    // L'ADF no ve del client sinó del context: `updateHidrant(id, adfId, input)`.
    const [id, adfId, input] = api.updateHidrant.mock.calls[0] ?? [];
    expect(id).toBe("h1");
    expect(adfId).toBe(278);
    expect(input?.ui_fields?.street).toBe("Carrer Nou");
    expect(input?.ui_fields?.estat).toBe("Operatiu");
    expect(input?.service_tags?.observacions).toBe("Clau nova");
  });

  it("esborrar demana confirmació i només crida l'API si s'accepta", async () => {
    api.deleteHidrant.mockResolvedValue(undefined);
    notifications.sendToTelegram.mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderForm();

    fireEvent.click(screen.getByText("Esborrar hidrant"));
    expect(api.deleteHidrant).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByText("Esborrar hidrant"));

    await waitFor(() => expect(api.deleteHidrant).toHaveBeenCalledWith("h1", 278));
    expect(api.deleteHidrant).toHaveBeenCalledTimes(1);
  });
});
