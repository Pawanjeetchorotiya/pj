#!/bin/sh
# Runs every suite at the same time and prints one line per suite; failures are shown in full.   Usage: sh tests/run-all.sh
cd "$(dirname "$0")/.." || exit 1
D=$(mktemp -d); T="sheet-test auto-test suite-e2e mobile-e2e e2e hospedia-e2e one-e2e"
for t in $T; do ( PJ_OUT="$D/$t" node "tests/$t.js" > "$D/$t.log" 2>&1; echo $? > "$D/$t.rc" ) & done; wait
bad=0; for t in $T; do r=$(cat "$D/$t.rc"); echo "$t: $(grep -E '[0-9]+/[0-9]+ passed' "$D/$t.log" | tail -1) (exit $r)"; [ "$r" = 0 ] || { bad=1; grep -v '^PASS' "$D/$t.log" | cut -c1-600; }; done
exit $bad
