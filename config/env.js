import dotenv from 'dotenv';
dotenv.config();

const requiredEnvVars = ['PORT', 'MONGO_URI', 'REDIS_URL'];

export function validateEnv() {
  const missing = requiredEnvVars.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(
      `❌ FATAL: Missing required environment variables: ${missing.join(', ')}`
    );
    process.exit(1);
  }
  console.log('✅ Environment configuration validated.');
}

export const config = {
  port: process.env.PORT || 3000,
  mongoUri: process.env.MONGO_URI,
  redisUrl: process.env.REDIS_URL,
  nodeEnv: process.env.NODE_ENV || 'development'
};
