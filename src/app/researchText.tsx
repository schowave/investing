import { renderResearch } from "./markdown.ts";

/** Recherche eines Einstufers, ganz oder ein Abschnitt davon; die Modelle schreiben sie englisch und in Markdown. */
export function ResearchText({ text }: { text: string }) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: renderResearch gibt rohes HTML nur als Text aus (html: false).
  return <div className="research" lang="en" data-lesetext dangerouslySetInnerHTML={{ __html: renderResearch(text) }} />;
}
