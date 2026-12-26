# The whole demo in one container: the app and the photo-analysis service. Needs about 700 MB of memory (use a 2 GB host);
# the experimental wrinkle model would add 1 GB, so it stays out. Data is synthetic and starts fresh with every restart.
FROM node:24-bookworm-slim AS app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev && rm -rf .next/cache

FROM python:3.13-slim-bookworm
COPY --from=app /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY services/vision/pyproject.toml services/vision/
COPY services/vision/vision_service services/vision/vision_service
RUN pip install --no-cache-dir -e services/vision onnxruntime
COPY --from=app /app/node_modules node_modules
COPY --from=app /app/.next .next
COPY --from=app /app/public public
COPY --from=app /app/package.json /app/next.config.ts ./
COPY --from=app /app/src src
COPY --from=app /app/packages packages
COPY services/vision/models/acne.onnx services/vision/models/acne.json services/vision/models/
COPY scripts/cloud.sh scripts/
RUN useradd -m skinmap && mkdir /data && chown -R skinmap /data .next
USER skinmap
ENV NODE_ENV=production SKINMAP_DATA_DIR=/data/app SKINMAP_DATASET_DIR=/data/dataset PORT=3000
EXPOSE 3000
CMD ["bash", "scripts/cloud.sh"]
