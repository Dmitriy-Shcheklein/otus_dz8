const pool = require('./db');

/**
 * Проверка существования таблицы accounts
 * @returns {Promise<boolean>}
 */
async function tableExists() {
  try {
    const result = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'accounts'
      );
    `);
    return result.rows[0].exists;
  } catch (error) {
    console.error('Error checking table existence:', error);
    throw error;
  }
}

/**
 * Создание таблицы accounts и индекса
 * @returns {Promise<void>}
 */
async function createTables() {
  try {
    // Создание таблицы аккаунтов
    await pool.query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL UNIQUE,
        balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Создание индекса для быстрого поиска по user_id
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
    `);

    console.log('Tables created successfully');
  } catch (error) {
    console.error('Error creating tables:', error);
    throw error;
  }
}

/**
 * Инициализация схемы базы данных
 * @returns {Promise<void>}
 */
async function initializeSchema() {
  try {
    const exists = await tableExists();
    
    if (!exists) {
      console.log('Tables do not exist, creating...');
      await createTables();
    } else {
      console.log('Tables already exist, skipping creation');
    }
  } catch (error) {
    console.error('Error initializing schema:', error);
    throw error;
  }
}

module.exports = {
  initializeSchema,
  tableExists,
  createTables
};

