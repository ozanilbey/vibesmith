#!/bin/sh
# Created by create-claude-app for decision do.migrations=on-deploy. See DECISIONS.md.
# Applies pending migrations, then starts the server. A failed migration exits non-zero and the
# deploy stops, which is the intended failure mode. Run as `npm run start:migrate` on a host with
# the repository checked out, or as the container command from an image that includes drizzle-kit
# (the `builder` stage of the Dockerfile; the standalone runner image does not).
set -e

npm run db:migrate

if [ -f ./server.js ]; then
  exec node server.js
fi
exec node .next/standalone/server.js
