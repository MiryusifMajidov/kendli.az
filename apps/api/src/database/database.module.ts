import { Global, Inject, Injectable, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';
import type { Env } from '../config/env.js';

export const DB = Symbol('DB');
export const PG_POOL = Symbol('PG_POOL');
export type Database = NodePgDatabase<typeof schema>;

/**
 * pg reports a dropped connection as an 'error' event, and an event nobody listens to ends the process. The pool
 * covers idle connections; the listener on each client covers those checked out in a transaction.
 */
export function createPool(connectionString: string): Pool {
  const logger = new Logger('Postgres');
  const pool = new Pool({ connectionString, max: 10 });
  const onError = (err: Error) => logger.error(`connection lost: ${err.message}`);
  pool.on('error', onError);
  pool.on('connect', (client) => client.on('error', onError));
  return pool;
}

@Injectable()
class PoolCloser implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}
  async onApplicationShutdown() {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => createPool(config.get('DATABASE_URL', { infer: true })),
    },
    { provide: DB, inject: [PG_POOL], useFactory: (pool: Pool): Database => drizzle(pool, { schema }) },
    PoolCloser,
  ],
  exports: [DB, PG_POOL],
})
export class DatabaseModule {}
