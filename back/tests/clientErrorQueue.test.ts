/**
 * Cua de simbolització dels errors del navegador.
 *
 * El que es fixa aquí: una feina alhora, l'ordre, el sostre de pendents i que
 * una feina trencada no aturi la resta. No toca ni la BD ni la xarxa.
 */
import { beforeEach, describe, expect, it } from "vitest";

import {
  CLIENT_ERROR_QUEUE_LIMIT,
  clientErrorQueueBusy,
  drainClientErrorQueue,
  enqueueClientErrorJob,
} from "../src/services/clientErrorQueue.js";

beforeEach(async () => {
  await drainClientErrorQueue();
});

describe("cua dels errors del navegador", () => {
  it("executa una feina alhora i les buida en ordre", async () => {
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    expect(
      enqueueClientErrorJob(async () => {
        order.push("primera");
        await gate;
      }),
    ).toBe(true);
    expect(
      enqueueClientErrorJob(async () => {
        order.push("segona");
      }),
    ).toBe(true);

    await new Promise((resolve) => setTimeout(resolve, 0));
    // La segona no comença fins que la primera no acaba.
    expect(order).toEqual(["primera"]);

    release();
    await drainClientErrorQueue();

    expect(order).toEqual(["primera", "segona"]);
    expect(clientErrorQueueBusy()).toBe(false);
  });

  it("rebutja la feina quan la cua és plena", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    enqueueClientErrorJob(async () => {
      await gate;
    });

    for (let i = 0; i < CLIENT_ERROR_QUEUE_LIMIT; i += 1) {
      expect(enqueueClientErrorJob(async () => undefined)).toBe(true);
    }
    // El sostre és de pendents: la que s'està executant no hi compta.
    expect(enqueueClientErrorJob(async () => undefined)).toBe(false);
    expect(clientErrorQueueBusy()).toBe(true);

    release();
    await drainClientErrorQueue();
    expect(clientErrorQueueBusy()).toBe(false);
  });

  it("una feina que falla no atura la cua", async () => {
    const ran: string[] = [];

    enqueueClientErrorJob(async () => {
      throw new Error("boom");
    });
    enqueueClientErrorJob(async () => {
      ran.push("després");
    });

    await drainClientErrorQueue();
    expect(ran).toEqual(["després"]);
  });
});
