#!/bin/bash
# Tests nas-update.sh (next to this file) against a fake `docker`.
# Nothing real is touched: the fake only writes text files in a temp folder
# ($TMPDIR/nas-update-test, reused each run). "Containers" and "images" are just lines there.
# Run: bash scraper-service/scripts/nas-update.test.sh (Git Bash on Windows). Exits 1 on any failure.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="${TMPDIR:-/tmp}/nas-update-test"
SRC="$HERE/nas-update.sh"
mkdir -p "$WORK/bin"
: > "$WORK/key.json"

# Fake docker. $STATE holds the container's image ID, or "none" if there is no container.
# $LOG records the calls that matter: run <image>, rmi <id>, logout.
cat > "$WORK/bin/docker" <<'EOF'
#!/bin/sh
cur=$(cat "$STATE")
case "$1" in
  login) exit 0 ;;
  logout) echo "logout" >> "$LOG"; exit 0 ;;
  pull) [ "${FAIL_PULL:-}" = 1 ] && { echo "pull failed" >&2; exit 1; }; exit 0 ;;
  image) echo "$NEW" ;;
  inspect)
    [ "$cur" = none ] && exit 1
    case "$3" in *State*) echo "$RUNNING" ;; *) echo "$cur" ;; esac ;;
  rm) echo none > "$STATE" ;;
  run)
    for a; do img="$a"; done
    # A registry reference (…/cashflow:<tag>) means the freshly pulled image.
    case "$img" in */cashflow:*) img="$NEW" ;; esac
    echo "run $img" >> "$LOG"
    echo "$img" > "$STATE" ;;
  logs)
    case " $READY_IDS " in
      *" $cur "*) echo "Scraper service listening on port 8080" ;;
      *) echo "Error: something broke" ;;
    esac ;;
  rmi) echo "rmi $2" >> "$LOG" ;;
esac
EOF
chmod +x "$WORK/bin/docker"

# Same script, but with the test key path and no 1s waits.
sed -e "s#/share/cashflow-secrets/gcp-key.json#$WORK/key.json#" -e 's/sleep 1/:/' "$SRC" > "$WORK/nas-update.sh"

pass=0
fail=0
# check <name> <expected exit> <expected log, ;-separated> <env...> [-- tag]
check() {
  name="$1"; want_exit="$2"; want_log="$3"; shift 3
  envs=(); tag=()
  while [ $# -gt 0 ]; do
    if [ "$1" = "--" ]; then shift; tag=("$@"); break; fi
    envs+=("$1"); shift
  done
  : > "$WORK/log"
  env "${envs[@]}" STATE="$WORK/state" sh -c 'echo "${PREV:-none}" > "$STATE"'
  out=$(env PATH="$WORK/bin:$PATH" LOG="$WORK/log" STATE="$WORK/state" "${envs[@]}" \
        sh "$WORK/nas-update.sh" "${tag[@]}" 2>&1)
  got_exit=$?
  got_log=$(grep -v '^logout$' "$WORK/log" | paste -sd ';' -)
  logged_out=$(grep -c '^logout$' "$WORK/log")
  if [ "$got_exit" = "$want_exit" ] && [ "$got_log" = "$want_log" ] && [ "$logged_out" -ge 1 ]; then
    echo "PASS  $name"
    pass=$((pass + 1))
  else
    echo "FAIL  $name"
    echo "      exit: want $want_exit, got $got_exit"
    echo "      calls: want [$want_log], got [$got_log]; logouts: $logged_out"
    echo "$out" | sed 's/^/      | /'
    fail=$((fail + 1))
  fi
}

check "already up to date"         0 ""                            NEW=sha256:B PREV=sha256:B RUNNING=true  READY_IDS=sha256:B
check "same image, stopped"        0 "run sha256:B"                NEW=sha256:B PREV=sha256:B RUNNING=false READY_IDS=sha256:B
check "new image starts"           0 "run sha256:B;rmi sha256:A"   NEW=sha256:B PREV=sha256:A RUNNING=true  READY_IDS="sha256:A sha256:B"
check "new image fails, rollback"  1 "run sha256:B;run sha256:A"   NEW=sha256:B PREV=sha256:A RUNNING=true  READY_IDS=sha256:A
check "no container, starts"       0 "run sha256:B"                NEW=sha256:B PREV= RUNNING= READY_IDS=sha256:B
check "no container, fails"        1 "run sha256:B"                NEW=sha256:B PREV= RUNNING= READY_IDS=
check "pinned commit tag"          0 "run sha256:C;rmi sha256:A"   NEW=sha256:C PREV=sha256:A RUNNING=true  READY_IDS="sha256:A sha256:C" -- abc1234
check "pull fails, nothing touched" 1 ""                           NEW=sha256:B PREV=sha256:A RUNNING=true  READY_IDS=sha256:B FAIL_PULL=1

echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
