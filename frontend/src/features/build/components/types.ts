import type { Build } from '../model';

/** Panels change the build by passing one of the pure transitions in model.ts. */
export type BuildUpdater = (change: (build: Build) => Build) => void;
