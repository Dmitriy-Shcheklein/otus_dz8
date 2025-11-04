const express = require('express');
const { createUser } = require('./userController');
const pool = require('./db');
const { initializeSchema } = require('./migrations');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware для парсинга JSON
app.use(express.json());

// Проверка подключения к БД и инициализация схемы при старте
async function initializeDatabase() {
  try {
    // Проверка подключения к БД
    await pool.query('SELECT NOW()');
    console.log('Database connection established');
    
    // Инициализация схемы (создание таблиц если не существуют)
    await initializeSchema();
  } catch (error) {
    console.error('Database initialization failed:', error);
    process.exit(1);
  }
}

// Роуты
app.post('/api/users', createUser);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'user-service' });
});

// Обработка ошибок
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// Запуск сервера
async function startServer() {
  await initializeDatabase();
  
  app.listen(PORT, () => {
    console.log(`User service is running on port ${PORT}`);
  });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM signal received: closing HTTP server');
  await pool.end();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT signal received: closing HTTP server');
  await pool.end();
  process.exit(0);
});

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

