
'use strict';

// Minimal forward-only migration runner:
// applies db/migrations/*.sql in filename order.

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config/env');
const logger = require('../utils/logger');

async function migrate() {
  config.validate();

  const conn = await mysql.createConnection({
    ...config.db,
    multipleStatements: true,
    charset: 'utf8mb4'
  });

  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(190) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const [done] = await conn.query(
      'SELECT name FROM schema_migrations'
    );

    const applied = new Set(done.map((r) => r.name));

    const dir = path.join(__dirname, 'migrations');

    const files = fs.readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    let count = 0;

    for (const file of files) {
      if (applied.has(file)) {
        continue;
      }

      logger.info(`Applying migration ${file}`);

      const migrationSql = fs.readFileSync(
        path.join(dir, file),
        'utf8'
      );

      try {
        // Execute statements individually to identify the exact failure.
        const statements = migrationSql
          .split(';')
          .map((sql) => sql.trim())
          .filter((sql) => sql.length > 0);

        for (let i = 0; i < statements.length; i++) {
          try {
            await conn.query(statements[i]);
          } catch (e) {
            console.error('\n========== FAILED SQL STATEMENT ==========');
            console.error('Migration file:', file);
            console.error('Statement number:', i + 1);
            console.error('Failed statement:\n', statements[i]);
            console.error('Error code:', e.code);
            console.error('Error number:', e.errno);
            console.error('SQL state:', e.sqlState);
            console.error('SQL message:', e.sqlMessage);
            console.error('Error message:', e.message);
            const [warnings] = await conn.query('SHOW WARNINGS');
console.error('MySQL warnings:', warnings);

const [innodbStatus] = await conn.query(
  'SHOW ENGINE INNODB STATUS'
);

console.error(
  'InnoDB diagnostic information:',
  innodbStatus[0]?.Status
);
            console.error('==========================================\n');

            throw e;
          }
        }
      } catch (e) {
        throw e;
      }

      await conn.query(
        'INSERT INTO schema_migrations (name) VALUES (?)',
        [file]
      );

      count++;
    }

    logger.info(
      count
        ? `Applied ${count} migration(s)`
        : 'Database already up to date'
    );

    return count;
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  migrate().catch((e) => {
    logger.error('Migration failed', { err: e });
    process.exit(1);
  });
}

module.exports = migrate;
