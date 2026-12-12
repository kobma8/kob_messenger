FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY server.js ./

ENV PORT=9000
ENV TRUST_PROXY=true

EXPOSE 9000

USER node

CMD ["npm", "start"]
