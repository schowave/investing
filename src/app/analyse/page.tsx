import { redirect } from "next/navigation";
import { stockPath } from "../origin.ts";

// Die Analyse ist im Reiter „Überblick“ und „Zahlen“ der Aktienseite aufgegangen; alte Links führen dorthin.
export default async function Analysis(props: { searchParams: Promise<{ id?: string; q?: string; zeitraum?: string; ansicht?: string }> }) {
  const params = await props.searchParams;
  if (params.id) {
    const extra: Record<string, string> = {};
    if (params.zeitraum) extra.zeitraum = params.zeitraum;
    if (params.ansicht === "vergleich") extra.kurve = "vergleich";
    redirect(stockPath(params.id, "/", extra));
  }
  redirect(params.q ? `/vorrat?${new URLSearchParams({ q: params.q })}` : "/vorrat");
}
