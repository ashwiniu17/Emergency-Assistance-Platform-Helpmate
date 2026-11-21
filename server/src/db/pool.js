'use strict';
const mysql = require('mysql2/promise');
const config = require('../config/env');

let pool;
function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...config.db,
      waitForConnections: true,
      charset: 'utf8mb4',
      timezone: 'Z',
      decimalNumbers: true,
      multipleStatements: false, // defence in depth against stacked-query injection
    });
    // Store and compare all timestamps in UTC.
    pool.pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));
  }
  return pool;
}

/** Run a parameterised query. Always pass user input via `params`, never concatenate it into SQL. */
async function query(sql, params = [], conn) {
  const [rows] = await (conn || getPool()).query(sql, params);
  return rows;
}

/** Run fn inside a transaction; commits on success, rolls back on any throw. */
async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function close() { if (pool) { await pool.end(); pool = undefined; } }
module.exports = { getPool, query, withTransaction, close };
