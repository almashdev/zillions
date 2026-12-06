#!/usr/bin/env bash
# Zillions copy rules on top of the kit's text check:
#   1. no car words in what Zillions shows or sends (the code was ported from a car business);
#   2. no long dashes in emails and scripts either (the kit covers src, db, docs, packages);
#   3. no other brand's name in the email sources.
set -euo pipefail
HITS=0
if out="$(grep -rnIiE '\b(vehicle|rental|renter)s?\b' src emails --include=*.ts --include=*.tsx --include=*.css 2>/dev/null)"; then echo "$out"; echo "COPY CHECK: car words in Zillions source"; HITS=1; fi
if out="$(LC_ALL=C grep -rnI -e $'\xe2\x80\x94' -e $' \xe2\x80\x93 ' emails scripts tests 2>/dev/null)"; then echo "$out"; echo "COPY CHECK: long dash"; HITS=1; fi
# REQ-085: the quiet blog (src/features/notes) names the other Almash businesses on purpose.
if out="$(grep -rnIiE 'carmacars|cleanguys|adrunners|tokenrocket|piggybank|boook' emails src/app src/features --exclude-dir=notes 2>/dev/null)"; then echo "$out"; echo "COPY CHECK: another brand is named"; HITS=1; fi
[ "$HITS" = "0" ] || exit 1
echo "text check passed"
