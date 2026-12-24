#!/bin/bash
# Tests image-fingerprint.sh (next to this file) on a small fake repo in a temp folder.
# Run: bash scraper-service/scripts/image-fingerprint.test.sh (Git Bash on Windows). Exits 1 on any failure.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$HERE/image-fingerprint.sh"
REPO="${TMPDIR:-/tmp}/image-fingerprint-test"
rm -rf "$REPO"
mkdir -p "$REPO/shared/src" "$REPO/scraper-service/src" "$REPO/dashboard/src"
for file in package.json package-lock.json tsconfig.base.json shared/package.json shared/tsconfig.json \
  scraper-service/package.json scraper-service/tsconfig.json scraper-service/Dockerfile \
  shared/src/a.ts scraper-service/src/b.ts dashboard/src/c.ts; do
  echo "$file" > "$REPO/$file"
done

pass=0
fail=0
fingerprint() { bash "$SRC" "$REPO" 2>/dev/null; }
expect() {
  if [ "$2" = "$3" ]; then echo "PASS  $1"; pass=$((pass + 1)); else echo "FAIL  $1: [$2] vs [$3]"; fail=$((fail + 1)); fi
}
differ() {
  if [ "$2" != "$3" ]; then echo "PASS  $1"; pass=$((pass + 1)); else echo "FAIL  $1: both [$2]"; fail=$((fail + 1)); fi
}

first=$(fingerprint)
expect "is 12 hex characters" "$(echo "$first" | grep -cE '^[0-9a-f]{12}$')" 1
expect "is the same when nothing changed" "$(fingerprint)" "$first"

echo changed > "$REPO/dashboard/src/c.ts"
expect "ignores files outside the image" "$(fingerprint)" "$first"

echo changed > "$REPO/scraper-service/src/b.ts"
second=$(fingerprint)
differ "changes with a scraper source file" "$second" "$first"

echo changed > "$REPO/package-lock.json"
differ "changes with the lockfile" "$(fingerprint)" "$second"
third=$(fingerprint)

mv "$REPO/shared/src/a.ts" "$REPO/shared/src/renamed.ts"
differ "changes when a file is renamed" "$(fingerprint)" "$third"

rm "$REPO/scraper-service/Dockerfile"
out=$(bash "$SRC" "$REPO" 2>/dev/null)
expect "fails when a listed file is missing" "$?" 1
expect "and prints no fingerprint then" "$out" ""

echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
