#!/usr/bin/env bash
# Vérifie les droits et les parcours sur une ferme de démo neuve et jetable (aucun effet sur vos données).
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=avicotogo-test DB_PASSWORD=test-only APP_SECRET=$(printf 'x%.0s' {1..40}) MEDIA_KEY=$(printf 'k%.0s' {1..30}) DEMO=true DEMO_PASSWORD=demo-test-123 ADMIN_EMAIL= SMTP_HOST= RTMP_PORT=0
dc() { docker compose --env-file /dev/null -f compose.yaml "$@"; }
trap 'dc down -v --remove-orphans >/dev/null 2>&1' EXIT
dc up -d --build --wait db media api >/dev/null
docker run --rm --network avicotogo-test_public -v "$PWD/tests:/t:ro" -e API=http://api:8080 -e PW=$DEMO_PASSWORD node:24-alpine node --test /t/api.test.mjs
