#!/usr/bin/env bash
# The text check of the release: no long dashes, no focused tests, no obvious secrets (the kit's check), then the
# Zillions rules in check-text.extra.sh.
exec bash "$(dirname "${BASH_SOURCE[0]}")/../node_modules/@almash/kit/bin/check-text.sh"
