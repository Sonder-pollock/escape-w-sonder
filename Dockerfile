# Stage 1: Build
FROM node:20-alpine AS builder
WORKDIR /app

# Copy package files first
COPY package*.json ./

# Install all dependencies (including dev)
RUN npm install

# Copy app code
COPY . .

# Build Next.js app
RUN npm run build

# Stage 2: Production
FROM node:20-alpine AS runner
WORKDIR /app

# Copy only necessary files
COPY --from=builder /app/package*.json ./
RUN npm install --omit=dev

# Copy built files from builder
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./next.config.ts

# Expose the port Cloud Run expects
EXPOSE 8080

ENV PORT=8080
ENV NODE_ENV=production

# Start the app
CMD ["npm", "start"]
