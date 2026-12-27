import { getEnv } from "../utils/get-env";

function getFirstEnv(keys: string[], defaultValue?: string): string {
  for (const key of keys) {
    const value = process.env[key];
    if (value !== undefined && value !== "") {
      return value;
    }
  }
  if (defaultValue !== undefined) {
    return defaultValue;
  }
  return getEnv(keys[0]!);
}

const envConfig = () => ({
  NODE_ENV: getEnv("NODE_ENV", "development"),

  PORT: getEnv("PORT", "8000"),
  BASE_PATH: getEnv("BASE_PATH", "/api"),
  MONGO_URI: getFirstEnv(["MONGODB_URI", "MONGO_URI"], ""),

  FRONTEND_ORIGIN: getFirstEnv(["CLIENT_URL", "FRONTEND_ORIGIN"], "http://localhost:5173"),
  ALLOWED_ORIGINS: getEnv("ALLOWED_ORIGINS", ""),

  CLERK_PUBLISHABLE_KEY: getEnv("CLERK_PUBLISHABLE_KEY", ""),
  CLERK_SECRET_KEY: getEnv("CLERK_SECRET_KEY", ""),
  CLERK_WEBHOOK_SIGNING_SECRET: getEnv("CLERK_WEBHOOK_SIGNING_SECRET", ""),

  GEMINI_API_KEY: getEnv("GEMINI_API_KEY", ""),

  CLOUDINARY_CLOUD_NAME: getEnv("CLOUDINARY_CLOUD_NAME", ""),
  CLOUDINARY_API_KEY: getEnv("CLOUDINARY_API_KEY", ""),
  CLOUDINARY_API_SECRET: getEnv("CLOUDINARY_API_SECRET", ""),

  RESEND_API_KEY: getEnv("RESEND_API_KEY", ""),
  RESEND_MAILER_SENDER: getEnv("RESEND_MAILER_SENDER", ""),
});

export const Env = envConfig();
