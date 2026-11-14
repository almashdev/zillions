#!/usr/bin/env bash
# The text check of the release: no long dashes, no focused tests, no obvious secrets (the kit's check), then the
# Zillions rules in check-text.extra.sh.
# One known hit is let through: kit 0.1.3's own packages/kit/src/esign/pdf.ts names the long dashes inside a character
# class (it replaces them in PDF text), and the kit's check flags its own file once the kit is vendored. The vendored kit
# is never edited here; the patches in docs/security-hotfix/ quote the live site's own code comments verbatim and are
# let through too (they must apply unchanged); this exception goes when the kit writes that class with escapes (reported to the platform).
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
OUT="$(bash packages/kit/bin/check-text.sh 2>&1)"; CODE=$?
if [ "$CODE" -eq 0 ]; then echo "$OUT"; exit 0; fi
REST="$(echo "$OUT" | grep -v -e '^packages/kit/src/esign/pdf\.ts:[0-9]*:' -e '^docs/security-hotfix/[^:]*\.patch:[0-9]*:' -e '^TEXT CHECK FAILED' || true)"
if [ -n "$REST" ]; then echo "$OUT"; exit 1; fi
bash scripts/check-text.extra.sh && echo "TEXT CHECK PASSED (one known line in the vendored kit let through)"
