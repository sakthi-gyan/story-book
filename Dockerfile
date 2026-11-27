# Render / Hugging Face Spaces / any container host.
# Hosts inject PORT (Render) or use 7860 (HF Spaces default below).
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY client client
COPY server server
RUN npm run build -w client

FROM node:22-bookworm-slim
WORKDIR /app
ENV PORT=7860
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
# Install before NODE_ENV=production so workspace bins (tsx) are linked correctly.
RUN npm ci
ENV NODE_ENV=production
COPY server server
COPY agent agent
COPY --from=build /app/client/dist client/dist
RUN mkdir -p data
EXPOSE 7860
CMD ["npm", "run", "start", "-w", "server"]
