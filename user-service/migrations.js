const pool = require('./db');

/**
 * Проверка существования таблицы users
 * @returns {Promise<boolean>}
 */
async function tableExists() {
  try {
    const result = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'users'
      );
    `);
    return result.rows[0].exists;
  } catch (error) {
    console.error('Error checking table existence:', error);
    throw error;
  }
}

/**
 * Создание таблицы users и индекса
 * @returns {Promise<void>}
 */
async function createTables() {
  try {
    // Создание таблицы пользователей
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Создание индекса для быстрого поиска по email
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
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

