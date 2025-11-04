const pool = require('./db');

/**
 * Проверка существования таблицы orders
 * @returns {Promise<boolean>}
 */
async function tableExists() {
  try {
    const result = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'orders'
      );
    `);
    return result.rows[0].exists;
  } catch (error) {
    console.error('Error checking table existence:', error);
    throw error;
  }
}

/**
 * Создание таблицы orders и индексов
 * @returns {Promise<void>}
 */
async function createTables() {
  try {
    // Создание таблицы заказов
    await pool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        account_id INTEGER,
        price DECIMAL(15, 2) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Создание индекса для быстрого поиска по user_id
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
    `);

    // Создание индекса для поиска по product_id
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_orders_product_id ON orders(product_id);
    `);

    // Создание индекса для поиска по статусу
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    `);

    // Создание индекса для поиска по account_id
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_orders_account_id ON orders(account_id);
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

