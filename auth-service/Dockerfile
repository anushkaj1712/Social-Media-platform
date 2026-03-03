FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (use npm install instead of npm ci for Windows compatibility)
RUN npm install

# Copy source code
COPY . .

EXPOSE 5001

CMD ["node", "server.js"]