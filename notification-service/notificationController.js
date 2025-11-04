const pool = require('./db');

/**
 * Отправка сообщения (уведомления)
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function sendMessage(req, res) {
  try {
    const { order_id, payment_result } = req.body;

    // Валидация входных данных
    if (!order_id || payment_result === undefined) {
      return res.status(400).json({
        error: 'order_id and payment_result are required'
      });
    }

    // Проверка что order_id является числом
    const orderId = parseInt(order_id, 10);
    if (isNaN(orderId) || orderId <= 0) {
      return res.status(400).json({
        error: 'order_id must be a positive integer'
      });
    }

    // Валидация payment_result (только success или failed)
    const paymentResult = String(payment_result).toLowerCase();
    
    if (paymentResult !== 'success' && paymentResult !== 'failed') {
      return res.status(400).json({
        error: 'payment_result must be either "success" or "failed"'
      });
    }

    // Сохранение уведомления в БД
    // sent_at будет автоматически установлен как CURRENT_TIMESTAMP
    const query = `
      INSERT INTO notifications (order_id, payment_result)
      VALUES ($1, $2)
      RETURNING id, order_id, payment_result, sent_at
    `;

    const result = await pool.query(query, [orderId, paymentResult]);

    res.status(201).json({
      message: 'Notification sent successfully',
      notification: {
        id: result.rows[0].id,
        order_id: result.rows[0].order_id,
        payment_result: result.rows[0].payment_result,
        sent_at: result.rows[0].sent_at
      }
    });

  } catch (error) {
    console.error('Error sending notification:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
}

/**
 * Получение уведомлений по order_id
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function getNotificationsByOrderId(req, res) {
  try {
    const { order_id } = req.params;

    // Проверка что order_id является числом
    const orderId = parseInt(order_id, 10);
    if (isNaN(orderId) || orderId <= 0) {
      return res.status(400).json({
        error: 'order_id must be a positive integer'
      });
    }

    const query = `
      SELECT id, order_id, payment_result, sent_at
      FROM notifications
      WHERE order_id = $1
      ORDER BY sent_at DESC
    `;

    const result = await pool.query(query, [orderId]);

    res.status(200).json({
      notifications: result.rows.map(row => ({
        id: row.id,
        order_id: row.order_id,
        payment_result: row.payment_result,
        sent_at: row.sent_at
      }))
    });

  } catch (error) {
    console.error('Error getting notifications:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
}

module.exports = {
  sendMessage,
  getNotificationsByOrderId
};

