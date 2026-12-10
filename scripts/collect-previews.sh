#!/usr/bin/env bash
# Adds the pull request previews to a built site, so one Pages deployment
# carries the live site and a copy of every open pull request:
#
#   <out>/pr-preview/pr-<number>/
#
# A preview is the `preview-pr-<number>` artifact that CI built for the pull
# request (see the build job in .github/workflows/ci.yml). This script only
# downloads and unpacks those artifacts; it never checks out or runs a pull
# request's code, which is what lets the deploy workflow call it.
#
# A pull request gets a preview only when
#   - it is open,
#   - its branch is in this repository (not a fork), and
#   - its author is not a bot (so not Dependabot),
# and the artifact must come from a run of this repository's own branches.
# What is published on the live site's address is then always something a
# person with write access pushed.
#
# Usage: GH_TOKEN=... scripts/collect-previews.sh <owner/repo> <out-dir>
# Needs gh, jq and unzip. Prints one line per pull request, and when
# GITHUB_OUTPUT is set writes `previews`: a JSON object of pull request
# number to the commit its preview was built from.
set -euo pipefail

repo="${1:?usage: collect-previews.sh <owner/repo> <out-dir>}"
out="${2:?usage: collect-previews.sh <owner/repo> <out-dir>}"

repo_id="$(gh api "repos/$repo" --jq .id)"
previews='{}'
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

pulls="$(gh api --paginate "repos/$repo/pulls?state=open&per_page=100" \
  --jq ".[] | select(.head.repo.id == $repo_id) | select(.user.type != \"Bot\") | .number")"

for number in $pulls; do
  # The newest artifact of that name that has not expired and was built from this repository.
  artifact="$(gh api "repos/$repo/actions/artifacts?name=preview-pr-$number&per_page=100" \
    --jq "[.artifacts[] | select(.expired | not) | select(.workflow_run.head_repository_id == $repo_id)]
          | sort_by(.created_at) | last // empty | \"\(.id) \(.workflow_run.head_sha)\"")"
  if [ -z "$artifact" ]; then
    echo "#$number: no preview built yet (or it has expired)"
    continue
  fi
  read -r id sha <<<"$artifact"

  gh api "repos/$repo/actions/artifacts/$id/zip" >"$work/$number.zip"
  target="$out/pr-preview/pr-$number"
  rm -rf "$target"
  mkdir -p "$target"
  unzip -q "$work/$number.zip" -d "$target"
  if [ ! -f "$target/index.html" ]; then
    echo "#$number: artifact $id has no index.html, left out"
    rm -rf "$target"
    continue
  fi

  previews="$(jq -c --arg number "$number" --arg sha "$sha" '. + {($number): $sha}' <<<"$previews")"
  echo "#$number: preview of $sha"
done

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  echo "previews=$previews" >>"$GITHUB_OUTPUT"
fi
