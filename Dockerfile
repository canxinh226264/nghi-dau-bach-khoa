FROM node:22-alpine

WORKDIR /app

COPY package.json server.js index.html sw.js ./
COPY css ./css
COPY js ./js
COPY db ./db

RUN mkdir -p /app/data/uploads

ENV NODE_ENV=production
ENV PORT=5173
ENV HOST=0.0.0.0

EXPOSE 5173

CMD ["node", "server.js"]
