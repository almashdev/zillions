// Guide me in Zillions (0060; kit guide-me, as the Almash site has it): one step file a workflow (flows/*.json). The steps
// name data-guide="..." elements on the live screens; flows.test.ts checks every name is there. docs/guide-me-coverage.md
// lists the coverage.
import type { Flow } from "@almash/kit/guide-me";
import moveOrder from "./flows/zil-move-order.json";
import sendQuote from "./flows/zil-send-quote.json";
import reportBug from "./flows/zil-report-bug.json";
import triageBug from "./flows/zil-triage-bug.json";
import trackOrder from "./flows/zil-track-order.json";

export const FLOWS: Flow[] = [moveOrder, sendQuote, reportBug, triageBug, trackOrder] as Flow[];
