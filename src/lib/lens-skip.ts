// Lens (REQ-112): Zillions' private pages on top of the kit's list (kit lens/model.ts lensSkip). The recorder and /api/lens both use it.
export const LENS_SKIP = /^\/(account|cart|checkout|quote|sign|files|app|app-links|investors?|staff|admin)(\/|$)/i;
