import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { createPool } from './database.module.js';

describe('createPool', () => {
  it('logs lost connections instead of letting them end the process', async () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const pool = createPool('postgres://u:p@localhost:5432/db');
    const client = new EventEmitter();
    pool.emit('connect', client as never);
    expect(() => pool.emit('error', new Error('idle'), client as never)).not.toThrow();
    expect(() => client.emit('error', new Error('in transaction'))).not.toThrow();
    expect(log).toHaveBeenCalledTimes(2);
    await pool.end();
    log.mockRestore();
  });
});
