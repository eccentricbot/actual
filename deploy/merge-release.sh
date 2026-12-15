#!/usr/bin/env bash
# Merge an official release into the current branch.
#
#   git fetch upstream tag v26.12.0
#   deploy/merge-release.sh v26.12.0
#
# The official history is not kept here. Its commit messages link to official
# issues, and pushing them could add references to those issues. Each release
# is one snapshot commit instead ("Official release vX.Y.Z") whose parent is
# the previous snapshot, so git still merges with the right common ancestor.
# Snapshots leave out the official .github/workflows/, which need runners and
# secrets this repository does not have.
#
# Exit codes: 0 merged and committed
#             3 the release is already in this branch
#             4 conflicts: the files are listed on stdout, the merge is left open
set -euo pipefail

tag=${1:?usage: merge-release.sh <tag>}
cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "The working tree has uncommitted changes; commit them first." >&2
  exit 1
fi

previous=$(git log -1 -E --grep='^Official release v[0-9]+\.[0-9]+\.[0-9]+$' --format=%H HEAD)
if [ -z "$previous" ]; then
  echo "No earlier 'Official release' snapshot in this branch." >&2
  exit 1
fi
if [ "$(git log -1 --format=%s "$previous")" = "Official release $tag" ]; then
  echo "$tag is already merged." >&2
  exit 3
fi

# Build the snapshot in a temporary index, without touching the working tree.
index=$(mktemp -u)
trap 'rm -f "$index"' EXIT
GIT_INDEX_FILE=$index git read-tree "$tag^{tree}"
GIT_INDEX_FILE=$index git rm -rq --cached --ignore-unmatch -- .github/workflows
tree=$(GIT_INDEX_FILE=$index git write-tree)
snapshot=$(git commit-tree "$tree" -p "$previous" -m "Official release $tag")

if ! git merge --no-ff -m "Merge official release $tag" "$snapshot" >&2; then
  conflicts=$(git diff --name-only --diff-filter=U)
  # No conflicted files means that the merge failed for another reason.
  [ -n "$conflicts" ] || exit 1
  echo "$conflicts"
  exit 4
fi
