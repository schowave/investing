import { describe, expect, it } from "vitest";
import { findIsin } from "./isinByLei.ts";

const LEI = "GR3KVMWVCR54YWQNXU90";
const SHARE = "US0708301041";

/** Anbieter und LEI-Register; `owners` sagt, welche Notiz die Suche nach einer ISIN trifft. */
function sources(options: {
  lei?: string | null;
  pages?: string[][];
  owners?: Record<string, string>;
  primary?: boolean;
  broken?: "map" | "register" | "answer";
}) {
  const { lei = LEI, pages = [[]], owners = {}, primary = false, broken } = options;
  const asked: string[] = [];
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/id-mapping")) {
      if (broken === "map") return new Response("", { status: 402 });
      return Response.json({ data: [{ symbol: url.searchParams.get("filter[symbol]"), lei }] });
    }
    if (url.hostname === "api.gleif.org") {
      if (broken === "register") return new Response("", { status: 503 });
      if (broken === "answer") return Response.json({ errors: [] });
      const page = Number(url.searchParams.get("page[number]"));
      return Response.json({
        data: pages[page - 1]!.map((isin) => ({ attributes: { isin } })),
        meta: { pagination: { lastPage: pages.length } },
      });
    }
    const isin = url.pathname.split("/").at(-1)!;
    asked.push(isin);
    const [Code, Exchange] = (owners[isin] ?? "NIX.F").split(".");
    return Response.json([{ Code, Exchange, Name: "", ISIN: null, isPrimary: primary }]);
  }) as typeof fetch;
  return { asked, fetchFn };
}

describe("findIsin", () => {
  it("findet unter Anleihen die Aktie und belegt sie mit der Suche des Anbieters", async () => {
    const { asked, fetchFn } = sources({
      pages: [
        ["US501797AK00", "CH0271171693"],
        ["USU51407AE17", "kaputt", SHARE],
      ],
      owners: { [SHARE]: "BBWI.US" },
    });
    expect(await findIsin("BBWI.US", "t", fetchFn)).toBe(SHARE);
    // Die Anleihen fragt sie gar nicht erst, die Heimat kommt zuerst.
    expect(asked).toEqual([SHARE]);
  });

  it("nimmt nichts, was zu einer anderen Notiz gehört", async () => {
    const { asked, fetchFn } = sources({ pages: [[SHARE, SHARE]], owners: { [SHARE]: "BBWI-P.US" } });
    expect(await findIsin("BBWI.US", "t", fetchFn)).toBeNull();
    expect(asked).toEqual([SHARE]);
    const abroad = sources({ pages: [["DE0007164600"]], owners: { DE0007164600: "SAP.XETRA" }, primary: true });
    expect(await findIsin("SAP.XETRA", "t", abroad.fetchFn)).toBe("DE0007164600");
    // Ein argentinisches Zertifikat trägt nicht die ISIN der Aktie dahinter.
    const certificate = sources({ pages: [["US6541061031"]], owners: { US6541061031: "NKE.BA" } });
    expect(await findIsin("NKE.BA", "t", certificate.fetchFn)).toBeNull();
  });

  it("kommt ohne LEI oder ohne Einträge mit nichts zurück und meldet Ausfälle", async () => {
    expect(await findIsin("A.US", "t", sources({ lei: null }).fetchFn)).toBeNull();
    expect(await findIsin("A.US", "t", sources({ lei: "zu kurz" }).fetchFn)).toBeNull();
    expect(await findIsin("A.US", "t", sources({}).fetchFn)).toBeNull();
    expect(await findIsin("A.US", "t", sources({ broken: "answer" }).fetchFn)).toBeNull();
    await expect(findIsin("A.US", "t", sources({ broken: "register" }).fetchFn)).rejects.toThrow("503");
    await expect(findIsin("A.US", "t", sources({ broken: "map" }).fetchFn)).rejects.toThrow();
  });
});
