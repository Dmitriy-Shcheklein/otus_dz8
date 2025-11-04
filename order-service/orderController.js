const pool = require('./db');

// URL сервисов (из переменных окружения или значения по умолчанию)
const BILLING_SERVICE_URL = process.env.BILLING_SERVICE_URL || 'http://billing-service:3003';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://notification-service:3004';

/**
 * Создание нового заказа
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function createOrder(req, res) {
  const client = await pool.connect();
  
  try {
    const { product_id, user_id, price } = req.body;

    // Валидация входных данных
    if (!product_id || !user_id || price === undefined) {
      client.release();
      return res.status(400).json({
        error: 'product_id, user_id and price are required'
      });
    }

    // Проверка что product_id является числом
    const productId = parseInt(product_id, 10);
    if (isNaN(productId) || productId <= 0) {
      client.release();
      return res.status(400).json({
        error: 'product_id must be a positive integer'
      });
    }

    // Проверка что user_id является числом
    const userId = parseInt(user_id, 10);
    if (isNaN(userId) || userId <= 0) {
      client.release();
      return res.status(400).json({
        error: 'user_id must be a positive integer'
      });
    }

    // Валидация price
    const orderPrice = parseFloat(price);
    if (isNaN(orderPrice) || orderPrice <= 0) {
      client.release();
      return res.status(400).json({
        error: 'price must be a positive number'
      });
    }

    // Начало транзакции
    await client.query('BEGIN');

    // Создание заказа со статусом pending
    const createOrderQuery = `
      INSERT INTO orders (product_id, user_id, price, status)
      VALUES ($1, $2, $3, 'pending')
      RETURNING id, product_id, user_id, account_id, price, status, created_at, updated_at
    `;

    const orderResult = await client.query(createOrderQuery, [productId, userId, orderPrice]);
    const order = orderResult.rows[0];

    let paymentResult = 'failed';
    let orderStatus = 'failed';
    let accountId = null;

    try {
      // Запрос к billing-service для списания денег
      const billingResponse = await fetch(`${BILLING_SERVICE_URL}/api/accounts/withdraw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: userId,
          amount: orderPrice
        })
      });

      if (billingResponse.status === 200) {
        const billingData = await billingResponse.json();
        paymentResult = 'success';
        orderStatus = 'success';
        // Извлекаем account_id из ответа billing-service
        if (billingData.account && billingData.account.id) {
          accountId = billingData.account.id;
        }
      } else if (billingResponse.status === 404) {
        // Аккаунт не существует
        await client.query('ROLLBACK');
        return res.status(404).json({
          error: 'Account not found for this user'
        });
      } else if (billingResponse.status === 400) {
        // Недостаточно средств
        const errorData = await billingResponse.json();
        paymentResult = 'failed';
        orderStatus = 'failed';
      } else {
        // Другая ошибка от billing-service
        paymentResult = 'failed';
        orderStatus = 'failed';
      }
    } catch (billingError) {
      console.error('Error calling billing-service:', billingError);
      paymentResult = 'failed';
      orderStatus = 'failed';
    }

    // Вызов API сервиса уведомлений
    try {
      await fetch(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: order.id,
          payment_result: paymentResult
        })
      });
    } catch (notificationError) {
      console.error('Error calling notification-service:', notificationError);
      // Не прерываем процесс, даже если уведомление не отправилось
    }

    // Обновление статуса заказа и account_id
    const updateOrderQuery = `
      UPDATE orders 
      SET status = $1, account_id = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
      RETURNING id, product_id, user_id, account_id, price, status, created_at, updated_at
    `;

    const updateResult = await client.query(updateOrderQuery, [orderStatus, accountId, order.id]);
    const updatedOrder = updateResult.rows[0];

    // Подтверждение транзакции
    await client.query('COMMIT');

    res.status(201).json({
      message: 'Order created successfully',
      order: {
        id: updatedOrder.id,
        product_id: updatedOrder.product_id,
        user_id: updatedOrder.user_id,
        account_id: updatedOrder.account_id,
        price: parseFloat(updatedOrder.price),
        status: updatedOrder.status,
        created_at: updatedOrder.created_at,
        updated_at: updatedOrder.updated_at
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating order:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  } finally {
    client.release();
  }
}

module.exports = {
  createOrder
};

