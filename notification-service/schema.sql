-- Создание таблицы уведомлений
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL,
    payment_result VARCHAR(20) NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Создание индекса для быстрого поиска по order_id
CREATE INDEX IF NOT EXISTS idx_notifications_order_id ON notifications(order_id);

-- Создание индекса для поиска по дате отправки
CREATE INDEX IF NOT EXISTS idx_notifications_sent_at ON notifications(sent_at);

