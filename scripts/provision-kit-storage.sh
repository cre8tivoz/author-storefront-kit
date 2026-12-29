#!/usr/bin/env bash
# Provision Neon Postgres and Vercel Blob storage for Vercel deployments.
# Note: Vercel Pro is required for commercial sales.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

missing=()
[[ -z "${VERCEL_TOKEN:-}" ]] && missing+=("VERCEL_TOKEN")
[[ -z "${VERCEL_SCOPE:-}" ]] && missing+=("VERCEL_SCOPE")
[[ -z "${VERCEL_PROJECT:-}" ]] && missing+=("VERCEL_PROJECT")

if (( ${#missing[@]} > 0 )); then
  echo "Error: missing required environment variable(s): ${missing[*]}" >&2
  echo "Usage: VERCEL_TOKEN=... VERCEL_SCOPE=<team-or-user> VERCEL_PROJECT=<project-name> [BLOB_STORE_NAME=...] [BLOB_ACCESS=private] $0" >&2
  echo "Create a token at https://vercel.com/account/tokens with Storage + Integrations access." >&2
  exit 1
fi

BLOB_STORE_NAME="${BLOB_STORE_NAME:-${VERCEL_PROJECT}-ebooks}"
BLOB_ACCESS="${BLOB_ACCESS:-private}"

echo "Linking Vercel project ${VERCEL_SCOPE}/${VERCEL_PROJECT}..."
npx vercel@latest link --yes --scope "$VERCEL_SCOPE" --project "$VERCEL_PROJECT"

echo "Checking Postgres env on production..."
if ! npx vercel@latest env ls production 2>/dev/null | grep -q "POSTGRES_URL"; then
  echo "Adding Neon Postgres via Vercel Marketplace..."
  echo "If this step is interactive, finish it in the browser, then re-run this script."
  npx vercel@latest integration add neon --scope "$VERCEL_SCOPE" || true
else
  echo "Postgres env vars already present."
fi

echo "Ensuring Blob store ${BLOB_STORE_NAME} (access: ${BLOB_ACCESS})..."
if ! npx vercel@latest blob list-stores --scope "$VERCEL_SCOPE" 2>/dev/null | grep -q "$BLOB_STORE_NAME"; then
  npx vercel@latest blob create-store "$BLOB_STORE_NAME" \
    --access "$BLOB_ACCESS" \
    --yes \
    --environment production \
    --environment preview \
    --scope "$VERCEL_SCOPE"
else
  echo "Blob store already exists."
fi

echo "Pulling env to .env.local..."
npx vercel@latest env pull .env.local --yes --scope "$VERCEL_SCOPE" --environment production

echo "Applying SQL migrations..."
set -a
# shellcheck disable=SC1091
source .env.local
set +a
npm run db:migrate

echo "Done. Confirm these env vars exist on Vercel production + preview:"
echo "  POSTGRES_URL, POSTGRES_PRISMA_URL, POSTGRES_URL_NON_POOLING, BLOB_READ_WRITE_TOKEN"
