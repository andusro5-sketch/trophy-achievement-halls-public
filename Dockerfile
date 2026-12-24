# Trophy & Achievement Halls - tiny container for a NAS (QNAP Container Station) or any always-on box.
FROM node:20-alpine
WORKDIR /app
COPY . .
ENV PORT=3000
EXPOSE 3000
VOLUME ["/app/data", "/app/cache"]
CMD ["node", "server.js"]
