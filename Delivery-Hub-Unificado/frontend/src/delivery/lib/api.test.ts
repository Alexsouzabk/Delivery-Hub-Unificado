import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

afterEach(() => {
  sessionStorage.removeItem("hh_token_cliente");
  vi.unstubAllGlobals();
});

describe("API session transport", () => {
  it("sends same-site cookies and never forwards legacy browser bearer tokens", async () => {
    sessionStorage.setItem("hh_token_cliente", "legacy-token");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('{"ok":true}', { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await api.get("/cliente/perfil", { perfil: "cliente" });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.credentials).toBe("include");
    expect(new Headers(options.headers).get("Authorization")).toBeNull();
  });
});
