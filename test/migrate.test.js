import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getPendingMigrations, splitSqlStatements } from '../src/migrate.js';

describe('getPendingMigrations', () => {
  it('orders sql files by filename and ignores non-sql entries', () => {
    const files = ['002_b.sql', 'README.txt', '001_a.sql', '010_d.sql', '.DS_Store'];
    const pending = getPendingMigrations(files, []);
    assert.deepEqual(pending, ['001_a.sql', '002_b.sql', '010_d.sql']);
  });

  it('skips versions that have already been applied', () => {
    const files = ['001_a.sql', '002_b.sql', '003_c.sql'];
    const pending = getPendingMigrations(files, ['001_a.sql', '002_b.sql']);
    assert.deepEqual(pending, ['003_c.sql']);
  });
});

describe('splitSqlStatements', () => {
  it('splits multiple statements and skips comment lines', () => {
    const sql = `
      -- create tables
      CREATE TABLE a (id int);
      CREATE TABLE b (id int);
    `;
    assert.deepEqual(splitSqlStatements(sql), [
      'CREATE TABLE a (id int)',
      'CREATE TABLE b (id int)',
    ]);
  });
});
