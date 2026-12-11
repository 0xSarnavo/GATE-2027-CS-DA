#!/bin/sh
set -e
mkdir -p /data
chown -R bun:bun /data 2>/dev/null || true
exec bun server/index.ts
