FROM node:22-alpine
ARG APP_VERSION=dev
ARG GIT_COMMIT=local
LABEL org.opencontainers.image.title="ReleaseGuard" org.opencontainers.image.revision="${GIT_COMMIT}"
ENV NODE_ENV=production PORT=8080 APP_VERSION=${APP_VERSION} GIT_COMMIT=${GIT_COMMIT} DEMO_MODE=false
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node src ./src
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8080/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","src/server.mjs"]
