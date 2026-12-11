FROM oven/bun:1.3.6

WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile && bun run build

ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
RUN mkdir -p /data
COPY docker-entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENTRYPOINT ["/entrypoint.sh"]

EXPOSE 3000
CMD ["bun", "server/index.ts"]
