FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM alpine:3.24
RUN apk upgrade --no-cache && apk add --no-cache "nginx>=1.30.9-r0" gettext-envsubst
# Keep the server unprivileged and its writable files outside the static web root.
RUN printf '%s\n' \
    'pid /tmp/nginx.pid;' \
    'error_log /dev/stderr warn;' \
    'events {}' \
    'http {' \
    '  include /etc/nginx/mime.types;' \
    '  access_log /dev/stdout;' \
    '  client_body_temp_path /tmp/client_temp;' \
    '  proxy_temp_path /tmp/proxy_temp;' \
    '  fastcgi_temp_path /tmp/fastcgi_temp;' \
    '  uwsgi_temp_path /tmp/uwsgi_temp;' \
    '  scgi_temp_path /tmp/scgi_temp;' \
    '  include /tmp/default.conf;' \
    '}' > /etc/nginx/nginx.conf
USER 101:101
COPY --from=build /app/dist/knowledge-assistant/browser /usr/share/nginx/html
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
ENV KNOWLEDGE_API_URL=http://knowledge-api:8080
ENV KNOWLEDGE_API_KEY=""
EXPOSE 8080
STOPSIGNAL SIGQUIT
CMD ["sh", "-ec", "umask 077; envsubst '$KNOWLEDGE_API_URL $KNOWLEDGE_API_KEY' < /etc/nginx/templates/default.conf.template > /tmp/default.conf; exec nginx -g 'daemon off;'"]
