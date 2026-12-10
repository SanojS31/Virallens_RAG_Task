FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV API_URL=http://server:4000
RUN npm run build
CMD ["npm", "start"]