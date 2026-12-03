FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY src ./src
# Carpeta de los PDF que sube el panel (volumen en docker compose).
RUN mkdir -p /datos/archivos && chown -R node:node /datos
ENV NODE_ENV=production ARCHIVOS_DIR=/datos/archivos
EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
