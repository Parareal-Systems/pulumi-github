#!/usr/bin/env bash
# Runs Pulumi on the newest state, and saves the state afterwards.
#   ./run.sh preview     what would change
#   ./run.sh up          change it
#   ./run.sh <command>   any other command that works on the stack (refresh, import, stack ...)
# In a pipeline the output goes to the private submodule (logs/), because this repository's logs are public and the
# output names private repositories.
set -euo pipefail; cd "$(dirname "$0")"
: "${PULUMI_CONFIG_PASSPHRASE:?set it to the passphrase of the stack}"
export GITHUB_TOKEN="${GITHUB_TOKEN:-$(gh auth token)}" PULUMI_SKIP_UPDATE_CHECK=true
command=${1:?preview, up or another Pulumi command}; shift
S() { git -C state "$@"; }
fail() { echo "$1" >&2; exit 1; }

# The commit the submodule points to may be old: always work on the newest state
[ -e state/.git ] || git submodule --quiet update --init state
S fetch -q origin main
if S show-ref -q --verify refs/heads/main; then
  [ -z "$(S rev-list origin/main..main)" ] || fail "state/ has commits that aren't pushed. Push them first."
fi
[ -z "$(S status --porcelain)" ] || fail "state/ has changes that aren't committed. Commit and push them first."
S checkout -q -B main origin/main

changes=true; [ "$command" = preview ] && changes=false
if $changes; then
  # A branch called "lock" on the state's repository. The push only works while there is none; the commit is a new one
  # each time, because pushing a commit that is already there counts as done.
  lock=$(S commit-tree 'main^{tree}' -p main -m "Locked by $(id -un)@$(uname -n) $$ $(date -u +%FT%TZ) $RANDOM")
  S push -q --force-with-lease=refs/heads/lock: origin "$lock:refs/heads/lock" 2>/dev/null ||
    fail "Somebody else is changing the organization. If that's not so, delete the branch 'lock' of the state repository."
fi

log=/dev/stdout
if [ -n "${CI:-}" ]; then mkdir -p state/logs; log=state/logs/$command.log; fi
result=0
case $command in
  preview) pulumi preview --stack org --non-interactive --diff "$@" > "$log" 2>&1 || result=$? ;;
  up) pulumi up --stack org --yes --non-interactive --diff "$@" > "$log" 2>&1 || result=$? ;;
  *) pulumi "$command" "$@" > "$log" 2>&1 || result=$? ;;
esac

# Also after a failure: part of the changes may have been made
if $changes; then S add -A; elif [ -n "${CI:-}" ]; then S add logs; fi
if ! S diff --cached --quiet; then
  S commit -q -m "pulumi $command${GITHUB_RUN_ID:+ (run $GITHUB_RUN_ID)}"
  S push -q origin main || fail "THE STATE IS NOT SAVED. Push state/ by hand before anybody runs this again; the lock stays until then."
fi
if $changes; then S push -q origin --delete lock; fi

if [ -n "${CI:-}" ]; then # only numbers, no names
  { echo "### pulumi $command: $([ $result = 0 ] && echo done || echo FAILED)"; echo '```'
    grep -E '^ +[-+~]* ?[0-9]+ (to |created|updated|deleted|replaced|unchanged|imported)' "$log" || echo "no summary"
    echo '```'; echo "The whole output is in \`logs/$command.log\` of the private state repository."; } | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
fi
exit $result
