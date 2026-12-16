#!/usr/bin/env bash
# Actualiza la demo online con la última versión de GitHub. Correr en el servidor:
#   sudo -u canchas /opt/gestor-canchas/infra/actualizar-demo.sh
set -euo pipefail
cd /opt/gestor-canchas
git pull --ff-only
export TURBO_TELEMETRY_DISABLED=1 ELECTRON_SKIP_BINARY_DOWNLOAD=1
pnpm install --frozen-lockfile
pnpm build
sudo systemctl restart gestor-canchas-demo
echo "Demo actualizada: $(git log -1 --format='%h %s')"
