import { headers } from 'next/headers';
import { DOM_GUARD_SCRIPT } from '@almash/kit/client-error';
import { SHELL_MARK_SCRIPT } from '@/lib/native/shell';

// Before React runs: the page survives the browser translating it (kit 0.1.7 client-error), and inside the store app
// <html data-shell="app"> is set before the first paint (Zillions only: the store app never opens a print shop's store).
// Carries the request's nonce.
export async function DomGuard({ shell = true }: { shell?: boolean }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return <><script nonce={nonce} dangerouslySetInnerHTML={{ __html: DOM_GUARD_SCRIPT }} />{shell && <script nonce={nonce} dangerouslySetInnerHTML={{ __html: SHELL_MARK_SCRIPT }} />}</>;
}
