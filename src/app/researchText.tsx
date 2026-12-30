import { renderResearch, researchLanguage } from "./markdown.ts";

/** Recherche eines Einstufers, ganz oder ein Abschnitt davon; die Modelle schreiben sie in Markdown. */
export function ResearchText({ text }: { text: string }) {
  const html = { __html: renderResearch(text) };
  // biome-ignore lint/security/noDangerouslySetInnerHtml: renderResearch gibt rohes HTML nur als Text aus (html: false).
  return <div className="research" lang={researchLanguage(text)} data-lesetext dangerouslySetInnerHTML={html} />;
}
