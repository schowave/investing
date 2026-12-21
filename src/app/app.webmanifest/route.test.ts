import { describe, expect, it } from "vitest";
import { GET } from "./route.ts";

describe("Web-App-Manifest", () => {
  it("nimmt die ganze Anwendung in den Bereich der App und startet auf der Watchlist", async () => {
    const response = GET();
    expect(response.headers.get("content-type")).toBe("application/manifest+json");
    expect(await response.json()).toMatchObject({ scope: "/", start_url: "/", display: "standalone" });
  });
});
