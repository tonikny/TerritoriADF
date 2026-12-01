// El servei MQTT és el que converteix missatges OwnTracks en posicions visibles.
// Aquí es prova la frontera: connexions (mockejades), identitat plana, parseig i
// descart de payloads, cicle de vida i gestió d'usuaris DynSec.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backendClientId, mqttNameFor, mqttService } from "../src/services/mqtt.js";
import { config } from "../src/utils/config.js";
import { APP_ID } from "../src/utils/appInfo.js";
import { asMqttClient, createFakeMqttClient, type FakeMqttClient } from "./helpers/mqtt.js";

const mqttMock = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock("mqtt", () => ({ default: mqttMock }));

type LogFn = (fields: Record<string, unknown>, msg: string) => void;

const loggerMock = vi.hoisted(() => {
  const child = {
    info: vi.fn<LogFn>(),
    warn: vi.fn<LogFn>(),
    error: vi.fn<LogFn>(),
    debug: vi.fn<LogFn>(),
  };
  return { logger: { child: vi.fn(() => child) }, child };
});
vi.mock("../src/utils/logger.js", () => ({ logger: loggerMock.logger }));

const dynsec = vi.hoisted(() => ({
  dynsecConnect: vi.fn(),
  dynsecCommand: vi.fn(),
  ensureRole: vi.fn(),
  ensureClient: vi.fn(),
}));
vi.mock("../src/services/dynsec.js", () => dynsec);

/** Arrenca el servei amb el broker connectat de seguida. */
async function startService(): Promise<FakeMqttClient> {
  const client = createFakeMqttClient();
  mqttMock.connect.mockReturnValue(client);

  const started = mqttService.start();
  await vi.waitFor(() => expect(mqttMock.connect).toHaveBeenCalled());
  client.emit("connect");
  await started;
  return client;
}

function publishLocation(
  client: FakeMqttClient,
  identity: string,
  payload: Record<string, unknown>,
): void {
  client.emit(
    "message",
    `${config.MQTT_TOPIC_PREFIX}/${identity}`,
    Buffer.from(JSON.stringify(payload)),
  );
}

const NOW_SECONDS = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  mqttMock.connect.mockReset();
  loggerMock.child.info.mockReset();
  loggerMock.child.warn.mockReset();
  loggerMock.child.error.mockReset();
  loggerMock.child.debug.mockReset();
  dynsec.dynsecConnect.mockReset();
  dynsec.dynsecCommand.mockReset();
  dynsec.ensureRole.mockReset();
  dynsec.ensureClient.mockReset();

  // Sense accés anònim (el cas de producció); l'admin sí que connecta.
  dynsec.dynsecConnect.mockImplementation(async (username?: string) => {
    if (!username) {
      throw new Error("Anonymous access disabled");
    }
    return asMqttClient(createFakeMqttClient());
  });
  dynsec.dynsecCommand.mockResolvedValue({});
  dynsec.ensureRole.mockResolvedValue(undefined);
  dynsec.ensureClient.mockResolvedValue(undefined);
});

afterEach(() => {
  mqttService.stop();
  vi.clearAllMocks();
});

describe("backendClientId", () => {
  it("inclou el pid i un sufix d'instància, i és estable dins del procés", () => {
    const id = backendClientId();

    expect(id).toBe(backendClientId());
    expect(id).toMatch(new RegExp(`^${APP_ID}-backend-${process.pid}-[0-9a-f]{8}$`));
    // Ja no és el clientId fix que compartien dues instàncies.
    expect(id).not.toBe(`${APP_ID}-backend`);
  });
});

describe("mqttNameFor", () => {
  it("aplanla les barres de la identitat MQTT", () => {
    expect(mqttNameFor("278/001")).toBe("278_001");
    expect(mqttNameFor("278/GI/001")).toBe("278_GI_001");
  });
});

describe("MqttService", () => {
  it("connecta com a backend, aplica DynSec i subscriu al prefix", async () => {
    const client = await startService();

    expect(mqttService.isAvailable()).toBe(true);
    // ClientId únic per procés: dues instàncies no es desconnecten entre elles.
    expect(mqttMock.connect).toHaveBeenCalledWith(
      config.MQTT_BROKER_URL,
      expect.objectContaining({ clientId: backendClientId(), reconnectPeriod: 0 }),
    );
    expect(client.subscribe).toHaveBeenCalledWith(
      `${config.MQTT_TOPIC_PREFIX}/#`,
      { qos: 1 },
      expect.any(Function),
    );
    // Bootstrap: roles de dispositiu i de backend, i client del backend.
    expect(dynsec.ensureRole).toHaveBeenCalledTimes(2);
    expect(dynsec.ensureClient).toHaveBeenCalledWith(
      expect.anything(),
      config.MQTT_BACKEND_USERNAME,
      config.MQTT_BACKEND_PASSWORD,
      "backend-service",
    );
  });

  it("desa les posicions vives i incrementa la revisió", async () => {
    const client = await startService();
    const before = mqttService.getPositionsRevision();

    publishLocation(client, "278_GI_001", {
      _type: "location",
      lat: 41.6,
      lon: 1.6,
      acc: 12,
      batt: 85,
      ts: NOW_SECONDS(),
    });

    expect(mqttService.getPositions().get("278_GI_001")).toMatchObject({
      lat: 41.6,
      lon: 1.6,
      accuracy: 12,
      battery: 85,
    });
    expect(mqttService.getPositionsRevision()).toBeGreaterThan(before);
  });

  it("accepta sub-topics de dispositiu i usa `tst` si no hi ha `ts`", async () => {
    const client = await startService();

    client.emit(
      "message",
      `${config.MQTT_TOPIC_PREFIX}/278_001/device`,
      Buffer.from(
        JSON.stringify({ _type: "location", lat: 41.5, lon: 2, batt: 50, tst: NOW_SECONDS() }),
      ),
    );

    expect(mqttService.getPositions().get("278_001")).toMatchObject({ lat: 41.5, lon: 2 });
  });

  it("descarta payloads que no són posicions vives", async () => {
    const client = await startService();

    // No és un location
    publishLocation(client, "278_001", { _type: "status", lat: 41.5, lon: 2 });
    // Massa antiga (més de 15 minuts)
    publishLocation(client, "278_001", {
      _type: "location",
      lat: 1,
      lon: 1,
      ts: NOW_SECONDS() - 3600,
    });
    // JSON trencat
    client.emit("message", `${config.MQTT_TOPIC_PREFIX}/278_001`, Buffer.from("{{{"));
    // Topic sense identitat després del prefix
    client.emit(
      "message",
      config.MQTT_TOPIC_PREFIX,
      Buffer.from(JSON.stringify({ _type: "location", lat: 1, lon: 1 })),
    );

    expect(mqttService.getPositions().size).toBe(0);
  });

  it("en aturar-se buida les posicions i deixa d'estar disponible", async () => {
    const client = await startService();
    publishLocation(client, "278_001", { _type: "location", lat: 41.5, lon: 2 });
    const revision = mqttService.getPositionsRevision();

    mqttService.stop();

    expect(mqttService.isAvailable()).toBe(false);
    expect(mqttService.getPositions().size).toBe(0);
    expect(mqttService.getPositionsRevision()).toBeGreaterThan(revision);
  });

  it("marca el broker no disponible si la connexió cau", async () => {
    const client = await startService();
    expect(mqttService.isAvailable()).toBe(true);

    client.emit("close");
    expect(mqttService.isAvailable()).toBe(false);

    client.emit("offline");
    expect(mqttService.isAvailable()).toBe(false);
  });

  it("registra la reconnexió com a warn, amb l'intent i el retard", async () => {
    const client = await startService();

    client.emit("close");

    expect(loggerMock.child.warn).toHaveBeenCalledWith(
      { delayMs: 5000, attempt: 1 },
      "MQTT reconnect scheduled",
    );
  });

  it("no avisa del tancament quan l'aturada és intencionada", async () => {
    const client = await startService();
    loggerMock.child.warn.mockReset();

    mqttService.stop();
    client.emit("close");

    // Ni "MQTT connection closed" ni una reconnexió programada: el cicle de
    // vida normal no ha d'assemblar-se a un flapping.
    expect(loggerMock.child.warn.mock.calls).toEqual([]);
  });

  it("diu quants ms ha durat la connexió quan es tanca", async () => {
    const client = await startService();

    client.emit("close");

    const closed = loggerMock.child.warn.mock.calls.find(
      ([, msg]) => msg === "MQTT connection closed",
    );
    expect(closed).toBeDefined();
    // Flapping = valor baix i repetit; una caiguda puntual = valor alt.
    const payload = closed?.[0] ?? {};
    expect(Object.keys(payload)).toEqual(["connectedMs"]);
    expect(typeof payload.connectedMs).toBe("number");
    expect(payload.connectedMs as number).toBeGreaterThanOrEqual(0);
  });

  it("crea l'usuari MQTT i, si ja existeix, n'actualitza la contrasenya", async () => {
    const client = await startService();
    const mqttClient = asMqttClient(client);

    await mqttService.createMqttUser("278_001", "pw");

    expect(dynsec.dynsecCommand).toHaveBeenCalledWith(mqttClient, {
      command: "createClient",
      username: "278_001",
      password: "pw",
      roles: [{ rolename: "owntracks-device" }],
    });

    dynsec.dynsecCommand
      .mockRejectedValueOnce(new Error("Client exists"))
      .mockResolvedValueOnce({});
    await mqttService.createMqttUser("278_001", "nova");

    expect(dynsec.dynsecCommand).toHaveBeenLastCalledWith(mqttClient, {
      command: "setClientPassword",
      username: "278_001",
      password: "nova",
    });
  });

  it("esborra l'usuari MQTT i exigeix connexió", async () => {
    mqttService.stop();
    await expect(mqttService.createMqttUser("278_001", "pw")).rejects.toThrow("MQTT no connectat");
    await expect(mqttService.deleteMqttUser("278_001")).rejects.toThrow("MQTT no connectat");

    const client = await startService();
    await mqttService.deleteMqttUser("278_001");

    expect(dynsec.dynsecCommand).toHaveBeenCalledWith(asMqttClient(client), {
      command: "deleteClient",
      username: "278_001",
    });
  });
});
