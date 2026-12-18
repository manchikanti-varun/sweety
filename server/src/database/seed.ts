// Creates the fictional demo account with sample readings. Run explicitly:
//   pnpm db:seed                      (development, compiled with tsx)
//   node dist/database/seed.js        (compiled, for example inside Docker)
import { closePool, pool } from '../config/database.js';
import { env } from '../config/env.js';
import { todayInAppTimezone } from '../validators/readings.validators.js';
import { assertSeedAllowed, demoAccountFromEnv, DemoSeedError, seedDemoData } from './demoSeed.js';

async function main(): Promise<void> {
  assertSeedAllowed({
    nodeEnv: env.NODE_ENV,
    databaseUrl: env.DATABASE_URL,
    allowDemoSeed: process.env.ALLOW_DEMO_SEED,
  });
  const account = demoAccountFromEnv(process.env);
  const result = await seedDemoData(pool, account, todayInAppTimezone());

  console.log(
    result.accountCreated
      ? 'Sweety demo data created successfully.'
      : 'Sweety demo account already existed. Its password and existing readings were left unchanged.',
  );
  console.log(`Demo account: ${result.email}`);
  console.log(`Date range: ${result.startDate} to ${result.endDate}`);
  console.log(`Readings inserted: ${result.inserted}`);
  console.log(`Existing readings preserved: ${result.preserved}`);
  console.log(`Total demo readings: ${result.totalReadings}`);
}

main()
  .catch((error: unknown) => {
    // Our own messages are safe to show. Anything else may contain connection
    // details, so only its type is printed.
    console.error(
      error instanceof DemoSeedError
        ? error.message
        : `Seeding failed and nothing was changed (${(error as Error)?.name ?? 'error'}: ${(error as { code?: string })?.code ?? 'see the database logs'}).`,
    );
    process.exitCode = 1;
  })
  .finally(() => closePool());
