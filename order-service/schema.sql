-- Создание таблицы заказов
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

-- Создание индекса для быстрого поиска по user_id
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);

-- Создание индекса для поиска по product_id
CREATE INDEX IF NOT EXISTS idx_orders_product_id ON orders(product_id);

-- Создание индекса для поиска по статусу
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- Создание индекса для поиска по account_id
CREATE INDEX IF NOT EXISTS idx_orders_account_id ON orders(account_id);

