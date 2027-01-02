// Lens (REQ-112): Zillions' private pages on top of the kit's list (kit lens/model.ts lensSkip). The recorder and /api/lens both use it.
export const LENS_SKIP = /^\/(account|cart|checkout|quote|q|gift-cards|sizes|po|review|notifications|shop|link-expired|staff-restore|sign|document|meet|calendar|files|app|app-links|investors?|staff|admin)(\/|$)/i;
