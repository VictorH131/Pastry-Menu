FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM deps AS development
COPY . .
EXPOSE 5174
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM deps AS build
COPY . .
ARG VITE_GOOGLE_CLIENT_ID
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
RUN npm run build

FROM caddy:2-alpine AS production
COPY --from=build /app/dist /srv
RUN printf ':80 {\n root * /srv\n encode zstd gzip\n try_files {path} /index.html\n file_server\n}\n' > /etc/caddy/Caddyfile
EXPOSE 80
