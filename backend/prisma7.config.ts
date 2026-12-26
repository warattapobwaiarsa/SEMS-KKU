import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7 no longer loads .env automatically. dotenv/config reads backend/.env
// in local development; production passes DATABASE_URL from the environment.
// process.env is used (not env()) so `prisma generate` works at image build time
// when DATABASE_URL is not set yet.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'ts-node prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
