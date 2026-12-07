/**
 * Privadesa del monitoratge (ADR 0019): minimització de la IP i redacció del
 * text que es desa. Són funcions pures; no toquen la BD ni la configuració.
 */
import { describe, expect, it } from "vitest";

import { redactText, truncateIp } from "../src/utils/privacy.js";

describe("minimització de la IP", () => {
  it("deixa la xarxa /24 a IPv4 i la /64 a IPv6", () => {
    expect(truncateIp("203.0.113.45")).toBe("203.0.113.0/24");
    expect(truncateIp("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2::/64");
  });

  it("no torna a retallar el que ja ho està", () => {
    expect(truncateIp("203.0.113.0/24")).toBe("203.0.113.0/24");
    expect(truncateIp("2001:db8:1:2::/64")).toBe("2001:db8:1:2::/64");
    expect(truncateIp("[ip]")).toBe("[ip]");
  });

  it("una adreça que no entén queda com a [ip]", () => {
    expect(truncateIp("localhost")).toBe("[ip]");
    expect(truncateIp("::1")).toBe("[ip]");
  });
});

describe("redacció del text", () => {
  it("treu correus, IPs, tokens i claus", () => {
    const text = "Falla anna@example.org des de 203.0.113.45 amb Bearer abc.def i token=s3cret";
    const clean = redactText(text, 500);

    expect(clean).toContain("[correu]");
    expect(clean).toContain("[ip]");
    expect(clean).toContain("Bearer [token]");
    expect(clean).toContain("token=[REDACTED]");
    expect(clean).not.toContain("anna@example.org");
    expect(clean).not.toContain("203.0.113.45");
    expect(clean).not.toContain("s3cret");
  });

  it("retalla al màxim després de redactar", () => {
    expect(redactText("x".repeat(50), 10)).toBe(`${"x".repeat(10)}…`);
  });

  it("no toca el text que no porta res", () => {
    expect(redactText("TypeError: boom", 500)).toBe("TypeError: boom");
  });
});
