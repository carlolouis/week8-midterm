# Step 1: Use an official lightweight Node.js base image
FROM node:22-alpine

# Step 2: Set working directory inside the container
WORKDIR /app

# Step 3: Copy package files first to leverage Docker layer caching
COPY package*.json ./

# Step 4: Install production dependencies
RUN npm ci --omit=dev

# Step 5: Copy application source code
COPY . .

# Step 6: Document the port the container listens on
EXPOSE 3000

# Step 7: Define default execution command
CMD ["npm", "start"]
