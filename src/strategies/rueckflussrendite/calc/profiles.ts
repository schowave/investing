// Profile der Rückflussrendite (Strategie 7.3): fokussiert und global.

import type { Profile } from "../../../portfolio/target.ts";

export const PROFILE_FOCUSED: Profile = {
  baseLimit: 0.15,
  minPosition: 0.03,
  maxPerSectorAndRegion: null,
  maxSectorShare: null,
  maxRegionShare: null,
  maxPositions: null,
  // 3 Punkte statt 1: Rückblick 2016 bis 2026, siehe Strategie 7.4.
  swapThreshold: 0.03,
  minReturn: 0.03,
};

export const PROFILE_GLOBAL: Profile = {
  baseLimit: 0.065,
  minPosition: 0.02,
  maxPerSectorAndRegion: 2,
  maxSectorShare: 0.2,
  maxRegionShare: 0.4,
  maxPositions: null,
  swapThreshold: 0.02,
  minReturn: 0.03,
};
