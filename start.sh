#!/usr/bin/env bash
# AVICOTOGO : ./start.sh          démarrer (ou mettre à jour après un git pull)
#             ./start.sh https    mettre en ligne avec DOMAIN
#             ./start.sh stop | logs | test | comptes
set -euo pipefail
cd "$(dirname "$0")"
say() { printf '\033[1;32m%s\033[0m\n' "$*"; }
die() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

command -v docker >/dev/null || die "Docker n'est pas installé : https://docs.docker.com/get-docker/"
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 est nécessaire."
docker info >/dev/null 2>&1 || die "Docker ne répond pas. Démarrez-le puis relancez."

get() { sed -n "s/^$1=//p" .env | tail -1; }
[ -f .env ] || { (umask 077; cp .env.example .env); chmod 600 .env; }
for k in DB_PASSWORD APP_SECRET MEDIA_KEY DEMO_PASSWORD; do
  if [ -z "$(get $k)" ]; then
    v=$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom 2>/dev/null | head -c $([ $k = DEMO_PASSWORD ] && echo 12 || echo 48) || true)
    sed "s/^$k=.*/$k=$v/" .env > .env.tmp && cat .env.tmp > .env && rm .env.tmp
  fi
done

accounts() {
  [ "$(get DEMO)" = true ] || return 0
  echo "  Mot de passe de démo de l'équipe : $(get DEMO_PASSWORD)"
  echo "  admin@  dg@  agronome@  comptable@  livreur@  stagiaire@   + demo.avicotogo"
  echo "  Client : client@demo.avicotogo (sans mot de passe, code affiché à l'écran)"
}

files=(-f compose.yaml)
case "${1:-start}" in
  start|https)
    if [ "${1:-}" = https ]; then
      [ -n "$(get DOMAIN)" ] || die "Ajoutez DOMAIN=votre-domaine dans .env"
      [ "$(get DEMO)" = false ] || die "Mettez DEMO=false dans .env avant d'ouvrir au public."
      files+=(-f compose.https.yaml)
    fi
    say "Préparation (quelques minutes la première fois)…"
    docker compose "${files[@]}" up -d --build --wait --remove-orphans || die "Le démarrage a échoué. Détails : ./start.sh logs"
    if [ "${1:-}" = https ]; then say "AVICOTOGO est en ligne : https://$(get DOMAIN)"; else
      port=$(get WEB_PORT); say "AVICOTOGO est prêt : http://localhost:${port:-3000}"
      ip=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.*src \([0-9.]*\).*/\1/p' || true)
      [ -z "$ip" ] || echo "  Sur un téléphone du même Wi-Fi : http://$ip:${port:-3000}"
    fi
    echo "  Espace équipe : /equipe"; accounts ;;
  stop) docker compose down --remove-orphans; say "Arrêté. Les données sont conservées." ;;
  logs) docker compose logs -f --tail=100 ;;
  comptes) accounts ;;
  test) bash tests/api.sh ;;
  *) die "Usage : ./start.sh [start|https|stop|logs|test|comptes]" ;;
esac
