#!/bin/bash
# 发布会柜台演示的录屏：用镜像起一个临时容器，载入 supabase/seed.sql，以柜员 teller01 录制存钱、取钱两段，
# 输出 public/counter-*.mp4（iPad 柜台尺寸 1180×820 的 2 倍像素，25 fps）和记录点击的 public/counter-*.json，
# 供 Remotion 合成平板镜头（npm run render），并把用到的音效从 docs/launch/sfx 复制进 public/sfx。
# 用法：docs/launch/demo/record.sh [镜像]（默认 dolphin-cloud:local）。只删除自己建的容器和数据卷。
set -euo pipefail
IMAGE=${1:-dolphin-cloud:local}
NAME=dolphin-demo-$$
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
MIGRATIONS=$(ls "$ROOT"/supabase/migrations/*.sql | wc -l | tr -d ' ')
remove() { docker rm -f "$NAME" >/dev/null 2>&1 || true; docker volume rm "$NAME-data" >/dev/null 2>&1 || true; }
trap remove EXIT
docker run -d --name "$NAME" -p 127.0.0.1::443 -v "$NAME-data:/data" -e DOLPHIN_DOMAIN=localhost "$IMAGE" >/dev/null
PORT=$(docker port "$NAME" 443/tcp | head -1 | sed 's/.*://')
for _ in $(seq 1 90); do
  [ "$(curl -sk -o /dev/null -w '%{http_code}' "https://localhost:$PORT/auth/v1/health")" = 200 ] \
    && [ "$(docker exec "$NAME" psql -U postgres -qAt -c "select count(*) from public.app_migrations" 2>/dev/null)" = "$MIGRATIONS" ] && break
  sleep 2
done
docker cp "$ROOT/supabase/seed.sql" "$NAME:/tmp/seed.sql"
docker exec "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q -f /tmp/seed.sql >/dev/null
mkdir -p "$HERE/public/sfx"
cp "$HERE"/../sfx/{tap,key,success,error}.wav "$HERE/public/sfx/" # 合成用的音效
DEMO_BASE="https://localhost:$PORT" DEMO_OUT="$HERE/public" PW="$ROOT/client/node_modules/@playwright/test" node "$HERE/counter.cjs"
for clip in counter-deposit counter-withdraw; do
  (cd "$HERE/public/$clip" && ffmpeg -loglevel error -y -f concat -i frames.txt -vf "fps=25,format=yuv420p" -c:v libx264 -crf 16 "../$clip.mp4")
  rm -r "${HERE:?}/public/$clip"
  echo "$HERE/public/$clip.mp4"
done
