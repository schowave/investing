import { PageSkeleton } from "../skeleton.tsx";

/** Platzhalter der Strategie und ihrer Unterseiten: Text statt Tabelle. */
export default function Loading() {
  return <PageSkeleton shape="text" />;
}
