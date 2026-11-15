// Words for customer problem reports (db 0034, zil.order_claims).
export const CLAIM_KIND: Record<string, string> = { misprint: "Print problem", damaged: "Arrived damaged", wrong_item: "Wrong item, colour or design", missing: "Pieces missing", sizing: "Wrong sizes", other: "Something else" };
export const CLAIM_STATUS: Record<string, string> = { open: "Waiting for a decision", reprinting: "Reprinting", reprint_shipped: "Reprint shipped", refund_pending: "Refund on its way", resolved: "Resolved", declined: "Closed without a change" };
export const CLAIM_FAULT: Record<string, string> = { shop: "The print shop", provider: "The blanks provider", carrier: "The carrier", zillions: "Our side (artwork, proof or order)", customer: "Nobody: as ordered and approved" };
