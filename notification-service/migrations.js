const pool = require('./db');

/**
 * Проверка существования таблицы notifications
 * @returns {Promise<boolean>}
 */
async function tableExists() {
  try {
    const result = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'notifications'
      );
    `);
    return result.rows[0].exists;
  } catch (error) {
    console.error('Error checking table existence:', error);
    throw error;
  }
}

/**
 * Создание таблицы notifications и индексов
 * @returns {Promise<void>}
 */
async function createTables() {
  try {
    // Создание таблицы уведомлений
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        order_id INTEGER NOT NULL,
        payment_result VARCHAR(20) NOT NULL,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Создание индекса для быстрого поиска по order_id
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_notifications_order_id ON notifications(order_id);
    `);

    // Создание индекса для поиска по дате отправки
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_notifications_sent_at ON notifications(sent_at);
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

