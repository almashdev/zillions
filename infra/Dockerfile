# The Zillions image (from the Almash infra template docker/app.Dockerfile). Built on the CI runner from the check
# job's `next build` (output: 'standalone'); nothing is built on the server.
#   docker build -f infra/Dockerfile -t almash/zillions-web:<commit> --build-arg VERSION=<commit> .
# The app answers GET /healthz (container health) and GET /api/health ({ok, biz, version, schema, db_schema}).
FROM node:22-bookworm-slim AS final
ARG VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 APP_VERSION=${VERSION} APP_ENV=production
WORKDIR /app
COPY --chown=node:node .next/standalone ./
COPY --chown=node:node .next/static ./.next/static
COPY --chown=node:node public ./public
RUN install -d -o node -g node /data/copies
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
