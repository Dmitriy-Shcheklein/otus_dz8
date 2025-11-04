const pool = require('./db');

// URL billing-service (из переменных окружения или значение по умолчанию)
const BILLING_SERVICE_URL = process.env.BILLING_SERVICE_URL || 'http://billing-service:3003';

/**
 * Создание нового пользователя
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function createUser(req, res) {
  try {
    const { email, password } = req.body;

    // Валидация входных данных
    if (!email || !password) {
      return res.status(400).json({
        error: 'Email and password are required'
      });
    }

    // Валидация формата email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        error: 'Invalid email format'
      });
    }

    // Проверка уникальности email и создание пользователя
    const query = `
      INSERT INTO users (email, password)
      VALUES ($1, $2)
      RETURNING id, email, created_at
    `;

    const result = await pool.query(query, [email, password]);
    const userId = result.rows[0].id;

    // Автоматическое создание аккаунта в биллинге
    await fetch(`${BILLING_SERVICE_URL}/api/accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        user_id: userId,
        balance: 0
      })
    });

    res.status(201).json({
      message: 'User created successfully',
      user: {
        id: result.rows[0].id,
        email: result.rows[0].email,
        created_at: result.rows[0].created_at
      }
    });

  } catch (error) {
    // Обработка ошибки уникальности email
    if (error.code === '23505') { // PostgreSQL unique violation error code
      return res.status(409).json({
        error: 'User with this email already exists'
      });
    }

    console.error('Error creating user:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
}

module.exports = {
  createUser
};

