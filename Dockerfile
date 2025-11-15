# Use Node 18
FROM node:18

# Set work dir
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install
RUN npm install

# Copy rest of code
COPY . .

# Expose port
EXPOSE 8080

# Start server
CMD ["npm", "start"]
