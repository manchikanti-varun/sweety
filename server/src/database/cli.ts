import { closePool, pool } from '../config/database.js';
import { logger } from '../config/logger.js';
import { migrate, migrationStatus } from './migrator.js';

async function main(): Promise<void> {
  const command = process.argv[2];

  if (command === 'up') {
    const applied = await migrate(pool);
    logger.info({ applied }, applied.length > 0 ? 'Migrations applied' : 'Database is up to date');
  } else if (command === 'status') {
    for (const { name, applied } of await migrationStatus(pool)) {
      console.log(`${applied ? 'applied ' : 'pending '} ${name}`);
    }
  } else {
    console.error('Usage: db:migrate | db:status');
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    logger.error({ err: error }, 'Migration command failed');
    process.exitCode = 1;
  })
  .finally(() => closePool());
