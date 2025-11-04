const pool = require('./db');

/**
 * Создание нового аккаунта
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function createAccount(req, res) {
  try {
    const { user_id, balance } = req.body;

    // Валидация входных данных
    if (!user_id) {
      return res.status(400).json({
        error: 'user_id is required'
      });
    }

    // Проверка что user_id является числом
    const userId = parseInt(user_id, 10);
    if (isNaN(userId) || userId <= 0) {
      return res.status(400).json({
        error: 'user_id must be a positive integer'
      });
    }

    // Валидация balance (если передан)
    let accountBalance = 0.00;
    if (balance !== undefined && balance !== null) {
      accountBalance = parseFloat(balance);
      if (isNaN(accountBalance) || accountBalance < 0) {
        return res.status(400).json({
          error: 'balance must be a non-negative number'
        });
      }
    }

    // Создание аккаунта
    const query = `
      INSERT INTO accounts (user_id, balance)
      VALUES ($1, $2)
      RETURNING id, user_id, balance, created_at
    `;

    const result = await pool.query(query, [userId, accountBalance]);

    res.status(201).json({
      message: 'Account created successfully',
      account: {
        id: result.rows[0].id,
        user_id: result.rows[0].user_id,
        balance: parseFloat(result.rows[0].balance),
        created_at: result.rows[0].created_at
      }
    });

  } catch (error) {
    // Обработка ошибки уникальности user_id
    if (error.code === '23505') { // PostgreSQL unique violation error code
      return res.status(409).json({
        error: 'Account for this user already exists'
      });
    }

    console.error('Error creating account:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
}

/**
 * Пополнение баланса на аккаунте
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function depositAccount(req, res) {
  const client = await pool.connect();
  
  try {
    const { user_id, amount } = req.body;

    // Валидация входных данных
    if (!user_id || amount === undefined) {
      return res.status(400).json({
        error: 'user_id and amount are required'
      });
    }

    // Проверка что user_id является числом
    const userId = parseInt(user_id, 10);
    if (isNaN(userId) || userId <= 0) {
      return res.status(400).json({
        error: 'user_id must be a positive integer'
      });
    }

    // Валидация amount
    const depositAmount = parseFloat(amount);
    if (isNaN(depositAmount) || depositAmount <= 0) {
      return res.status(400).json({
        error: 'amount must be a positive number'
      });
    }

    // Начало транзакции
    await client.query('BEGIN');

    // Проверка существования аккаунта и получение текущего баланса
    const accountQuery = 'SELECT id, user_id, balance FROM accounts WHERE user_id = $1 FOR UPDATE';
    const accountResult = await client.query(accountQuery, [userId]);

    if (accountResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Account not found for this user'
      });
    }

    const currentBalance = parseFloat(accountResult.rows[0].balance);
    const newBalance = currentBalance + depositAmount;

    // Обновление баланса
    const updateQuery = `
      UPDATE accounts 
      SET balance = $1 
      WHERE user_id = $2 
      RETURNING id, user_id, balance, created_at
    `;

    const updateResult = await client.query(updateQuery, [newBalance, userId]);

    // Подтверждение транзакции
    await client.query('COMMIT');

    res.status(200).json({
      message: 'Balance deposited successfully',
      account: {
        id: updateResult.rows[0].id,
        user_id: updateResult.rows[0].user_id,
        balance: parseFloat(updateResult.rows[0].balance),
        created_at: updateResult.rows[0].created_at
      },
      previous_balance: currentBalance,
      amount_deposited: depositAmount,
      new_balance: parseFloat(updateResult.rows[0].balance)
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error depositing balance:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  } finally {
    client.release();
  }
}

/**
 * Списание денег с баланса на аккаунте
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function withdrawAccount(req, res) {
  const client = await pool.connect();
  
  try {
    const { user_id, amount } = req.body;

    // Валидация входных данных
    if (!user_id || amount === undefined) {
      return res.status(400).json({
        error: 'user_id and amount are required'
      });
    }

    // Проверка что user_id является числом
    const userId = parseInt(user_id, 10);
    if (isNaN(userId) || userId <= 0) {
      return res.status(400).json({
        error: 'user_id must be a positive integer'
      });
    }

    // Валидация amount
    const withdrawAmount = parseFloat(amount);
    if (isNaN(withdrawAmount) || withdrawAmount <= 0) {
      return res.status(400).json({
        error: 'amount must be a positive number'
      });
    }

    // Начало транзакции
    await client.query('BEGIN');

    // Проверка существования аккаунта и получение текущего баланса
    const accountQuery = 'SELECT id, user_id, balance FROM accounts WHERE user_id = $1 FOR UPDATE';
    const accountResult = await client.query(accountQuery, [userId]);

    if (accountResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Account not found for this user'
      });
    }

    const currentBalance = parseFloat(accountResult.rows[0].balance);
    const newBalance = currentBalance - withdrawAmount;

    // Проверка, чтобы баланс не стал отрицательным
    if (newBalance < 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'Insufficient balance',
        current_balance: currentBalance,
        requested_amount: withdrawAmount,
        required_balance: currentBalance - withdrawAmount
      });
    }

    // Обновление баланса
    const updateQuery = `
      UPDATE accounts 
      SET balance = $1 
      WHERE user_id = $2 
      RETURNING id, user_id, balance, created_at
    `;

    const updateResult = await client.query(updateQuery, [newBalance, userId]);

    // Подтверждение транзакции
    await client.query('COMMIT');

    res.status(200).json({
      message: 'Balance withdrawn successfully',
      account: {
        id: updateResult.rows[0].id,
        user_id: updateResult.rows[0].user_id,
        balance: parseFloat(updateResult.rows[0].balance),
        created_at: updateResult.rows[0].created_at
      },
      previous_balance: currentBalance,
      amount_withdrawn: withdrawAmount,
      new_balance: parseFloat(updateResult.rows[0].balance)
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error withdrawing balance:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  } finally {
    client.release();
  }
}

/**
 * Получение аккаунта по user_id
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function getAccountByUserId(req, res) {
  try {
    const { user_id } = req.params;

    // Проверка что user_id является числом
    const userId = parseInt(user_id, 10);
    if (isNaN(userId) || userId <= 0) {
      return res.status(400).json({
        error: 'user_id must be a positive integer'
      });
    }

    const query = `
      SELECT id, user_id, balance, created_at
      FROM accounts
      WHERE user_id = $1
    `;

    const result = await pool.query(query, [userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Account not found for this user'
      });
    }

    res.status(200).json({
      account: {
        id: result.rows[0].id,
        user_id: result.rows[0].user_id,
        balance: parseFloat(result.rows[0].balance),
        created_at: result.rows[0].created_at
      }
    });

  } catch (error) {
    console.error('Error getting account:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
}

module.exports = {
  createAccount,
  depositAccount,
  withdrawAccount,
  getAccountByUserId
};

