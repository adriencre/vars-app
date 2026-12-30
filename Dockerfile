# La compilation tourne sur la machine locale, l'image finale vise l'architecture demandée (TrueNAS : amd64).
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Clé publique Supabase, visible dans le navigateur par nature. Ne jamais mettre la clé « secret ».
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_KEY=
RUN npm test && npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
