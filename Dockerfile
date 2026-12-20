FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node public ./public
COPY --chown=node:node src ./src
COPY --chown=node:node scripts ./scripts
RUN mkdir -p /data && chown -R node:node /data
USER node
ENV NODE_ENV=production DB_PATH=/data/arvista.sqlite PORT=3000
EXPOSE 3000
VOLUME ["/data"]
CMD ["node", "src/server.mjs"]
