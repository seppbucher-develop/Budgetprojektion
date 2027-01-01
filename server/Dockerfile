FROM node:22-alpine
WORKDIR /app
COPY sync-server.js .
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8787
CMD ["node", "sync-server.js"]
