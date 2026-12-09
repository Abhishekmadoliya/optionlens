import fs from 'node:fs';
import path from 'node:path';

const envLoader = process as NodeJS.Process & { loadEnvFile?: (filePath: string) => void };
for (const candidate of [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '..', '.env'),
]) {
  if (fs.existsSync(candidate)) envLoader.loadEnvFile?.(candidate);
}

const env = (key: string, fallback: string): string => process.env[key]?.trim() || fallback;

/** All environment access lives here so the rest of the code stays testable. */
export const config = {
  port: Number(env('PORT', '4000')),
  jwtSecret: env('JWT_SECRET', 'dev-only-change-me'),
  jwtExpiresIn: env('JWT_EXPIRES_IN', '12h'),
  riskFreeRate: Number(env('RISK_FREE_RATE', '0.065')),
  databaseUrl: env('DATABASE_URL', 'postgres://optionlens:optionlens@localhost:5432/optionlens'),
  databaseSsl: env('DATABASE_SSL', 'false') === 'true',
  mongoUrl: env('MONGO_URL', 'mongodb://localhost:27017/optionlens'),
  corsOrigin: env('CORS_ORIGIN', 'https://optionlens-zeta.vercel.app'),
  explainProvider: env('EXPLAIN_PROVIDER', 'mock') as 'mock' | 'llm',
  geminiApiKey: env('GEMINI_API_KEY', '') || env('GOOGLE_API_KEY', ''),
  geminiModel: env('GEMINI_MODEL', 'gemini-3.5-flash-lite'),
  seedDemo: env('SEED_DEMO', 'true') === 'true',
};
export const DEMO_USER = { email: 'demo@optionlens.dev', password: 'Demo@12345' };
