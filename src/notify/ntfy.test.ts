import { afterEach, describe, expect, it, vi } from "vitest";
import { notify, notifyConfigured } from "./ntfy.ts";

afterEach(() => vi.unstubAllEnvs());

describe("ntfy (Spezifikation 6.2)", () => {
  it("schickt nichts ohne Thema", async () => {
    vi.stubEnv("NTFY_TOPIC", "");
    const fetcher = vi.fn();
    expect(notifyConfigured()).toBe(false);
    expect(await notify({ title: "T", message: "M" }, { fetcher })).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("schickt JSON an den eigenen Server mit Token und meldet Fehler, ohne zu werfen", async () => {
    vi.stubEnv("NTFY_TOPIC", "thema");
    vi.stubEnv("NTFY_URL", "https://ntfy.example.org/");
    vi.stubEnv("NTFY_TOKEN", "tk");
    const fetcher = vi.fn(async () => new Response("", { status: 200 }));
    expect(await notify({ title: "Läufe", message: "Eine Anfrage" }, { fetcher })).toBe(true);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ntfy.example.org");
    expect(init.headers).toMatchObject({ Authorization: "Bearer tk", "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({ topic: "thema", title: "Läufe", message: "Eine Anfrage", tags: ["bell"] });

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await notify({ title: "T", message: "M" }, { fetcher: async () => new Response("", { status: 403 }) })).toBe(false);
    expect(
      await notify(
        { title: "T", message: "M" },
        {
          fetcher: async () => {
            throw new Error("offline");
          },
        },
      ),
    ).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
