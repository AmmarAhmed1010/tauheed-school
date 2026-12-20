#!/usr/bin/env bash
set -euo pipefail

: "${VERCEL_TOKEN:?Missing Vercel token}"
: "${VERCEL_ORG_ID:?Missing Vercel team ID}"
: "${VERCEL_PROJECT_ID:?Missing Vercel project ID}"
: "${RELEASE_SHA:?Missing release SHA}"
: "${GITHUB_OUTPUT:?Missing GitHub output file}"
[[ "$VERCEL_ORG_ID" =~ ^team_[A-Za-z0-9]+$ ]]
[[ "$VERCEL_PROJECT_ID" =~ ^prj_[A-Za-z0-9]+$ ]]
[[ "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]]

url="$(vercel deploy --prod --skip-domain --yes \
  --meta "releaseSha=$RELEASE_SHA" \
  --build-env "RELEASE_SHA=$RELEASE_SHA" --env "RELEASE_SHA=$RELEASE_SHA")"
DEPLOYMENT_URL="$url" node scripts/ci/vercel.mjs stage
# The verifier rejects malformed URLs before they can reach the output file.
printf 'url=%s\n' "$url" >> "$GITHUB_OUTPUT"
