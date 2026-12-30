FROM node:22-slim

WORKDIR /app
ENV LQ_SERVER_MODE=1

COPY src/features/manage-sources/districts/ ./src/features/manage-sources/districts/
COPY scripts/districts-cloudrun/entrypoint.mjs ./scripts/districts-cloudrun/entrypoint.mjs

USER node
ENTRYPOINT ["node", "scripts/districts-cloudrun/entrypoint.mjs"]
