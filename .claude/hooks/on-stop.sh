#!/usr/bin/env bash
# Stop hook: Claude may only finish once scripts/check.py passes. Exit 0 lets Claude stop;
# exit 2 sends it back with stderr as the reason. The check takes under a second, so it runs
# everywhere. After three failures in a row it lets Claude stop rather than looping.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 2
PY=$(command -v python3 || command -v python) || exit 0
git_dir=$(git rev-parse --git-dir 2>/dev/null) || git_dir=.
fail_file="$git_dir/claude-check-fails"

if out=$("$PY" scripts/check.py 2>&1); then
  rm -f "$fail_file"
  exit 0
fi

fails=$(( $(cat "$fail_file" 2>/dev/null || echo 0) + 1 ))
echo "$fails" >"$fail_file"
if [ "$fails" -ge 3 ]; then
  rm -f "$fail_file"
  echo "scripts/check.py has failed three times in a row; letting Claude stop so Ben can look." >&2
  exit 0
fi
printf 'scripts/check.py failed (attempt %s of 3). Fix the data or page, not the check:\n%s\n' "$fails" "$out" >&2
exit 2
