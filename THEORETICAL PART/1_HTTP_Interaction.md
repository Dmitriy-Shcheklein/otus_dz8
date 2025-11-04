# 1. Только HTTP взаимодействие

## Описание

Данный стиль взаимодействия использует синхронные HTTP запросы между сервисами. Order Service напрямую вызывает Billing Service и Notification Service через HTTP REST API.

## Sequence диаграмма

```mermaid
sequenceDiagram
    participant Client
    participant OrderService as Order Service
    participant OrderDB as Order DB
    participant BillingService as Billing Service
    participant BillingDB as Billing DB
    participant NotificationService as Notification Service
    participant NotificationDB as Notification DB

    Client->>OrderService: POST /api/orders<br/>{product_id, user_id, price}
    activate OrderService
    
    OrderService->>OrderDB: BEGIN TRANSACTION
    OrderService->>OrderDB: INSERT INTO orders<br/>(status: pending)
    OrderDB-->>OrderService: order_id
    
    OrderService->>BillingService: POST /api/accounts/withdraw<br/>{user_id, amount}
    activate BillingService
    BillingService->>BillingDB: BEGIN TRANSACTION
    BillingService->>BillingDB: SELECT balance WHERE user_id
    BillingDB-->>BillingService: account data
    
    alt Баланс достаточен
        BillingService->>BillingDB: UPDATE balance SET balance = balance - amount
        BillingDB-->>BillingService: account updated
        BillingService->>BillingDB: COMMIT
        BillingService-->>OrderService: 200 OK {account}
        Note over OrderService: payment_result = 'success'<br/>order_status = 'success'
    else Баланс недостаточен
        BillingService->>BillingDB: ROLLBACK
        BillingService-->>OrderService: 400 Bad Request {error}
        Note over OrderService: payment_result = 'failed'<br/>order_status = 'failed'
    end
    deactivate BillingService
    
    OrderService->>NotificationService: POST /api/notifications<br/>{order_id, payment_result}
    activate NotificationService
    NotificationService->>NotificationDB: INSERT INTO notifications
    NotificationDB-->>NotificationService: notification_id
    NotificationService-->>OrderService: 201 Created
    deactivate NotificationService
    
    OrderService->>OrderDB: UPDATE orders SET status, account_id
    OrderDB-->>OrderService: order updated
    OrderService->>OrderDB: COMMIT
    OrderDB-->>OrderService: committed
    deactivate OrderService
    
    OrderService-->>Client: 201 Created {order}
```

## API Описание (IDL)

### Order Service API

#### POST /api/orders

**Описание:** Создание нового заказа с автоматическим списанием средств и отправкой уведомления.

**Request:**
```json
{
  "product_id": 123,
  "user_id": 456,
  "price": 99.99
}
```

**Response (201 Created):**
```json
{
  "message": "Order created successfully",
  "order": {
    "id": 789,
    "product_id": 123,
    "user_id": 456,
    "account_id": 101,
    "price": 99.99,
    "status": "success",
    "created_at": "2025-11-04T19:00:00Z",
    "updated_at": "2025-11-04T19:00:00Z"
  }
}
```

**OpenAPI Specification:**
```yaml
paths:
  /api/orders:
    post:
      summary: Create a new order
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required:
                - product_id
                - user_id
                - price
              properties:
                product_id:
                  type: integer
                  minimum: 1
                user_id:
                  type: integer
                  minimum: 1
                price:
                  type: number
                  minimum: 0
      responses:
        '201':
          description: Order created successfully
          content:
            application/json:
              schema:
                type: object
                properties:
                  message:
                    type: string
                  order:
                    $ref: '#/components/schemas/Order'
        '400':
          description: Bad request
        '404':
          description: Account not found
        '500':
          description: Internal server error
```

### Billing Service API

#### POST /api/accounts/withdraw

**Описание:** Списывание средств с баланса аккаунта пользователя.

**Request:**
```json
{
  "user_id": 456,
  "amount": 99.99
}
```

**Response (200 OK):**
```json
{
  "message": "Amount withdrawn successfully",
  "account": {
    "id": 101,
    "user_id": 456,
    "balance": 50.01,
    "created_at": "2025-11-04T18:00:00Z"
  }
}
```

**Response (400 Bad Request):**
```json
{
  "error": "Insufficient balance"
}
```

**OpenAPI Specification:**
```yaml
paths:
  /api/accounts/withdraw:
    post:
      summary: Withdraw amount from user account
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required:
                - user_id
                - amount
              properties:
                user_id:
                  type: integer
                  minimum: 1
                amount:
                  type: number
                  minimum: 0
      responses:
        '200':
          description: Amount withdrawn successfully
          content:
            application/json:
              schema:
                type: object
                properties:
                  message:
                    type: string
                  account:
                    $ref: '#/components/schemas/Account'
        '400':
          description: Insufficient balance or invalid request
        '404':
          description: Account not found
        '500':
          description: Internal server error
```

### Notification Service API

#### POST /api/notifications

**Описание:** Отправка уведомления о результате оплаты заказа.

**Request:**
```json
{
  "order_id": 789,
  "payment_result": "success"
}
```

**Response (201 Created):**
```json
{
  "message": "Notification sent successfully",
  "notification": {
    "id": 1,
    "order_id": 789,
    "payment_result": "success",
    "sent_at": "2025-11-04T19:00:00Z"
  }
}
```

**OpenAPI Specification:**
```yaml
paths:
  /api/notifications:
    post:
      summary: Send notification about order payment result
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required:
                - order_id
                - payment_result
              properties:
                order_id:
                  type: integer
                  minimum: 1
                payment_result:
                  type: string
                  enum: [success, failed]
      responses:
        '201':
          description: Notification sent successfully
          content:
            application/json:
              schema:
                type: object
                properties:
                  message:
                    type: string
                  notification:
                    $ref: '#/components/schemas/Notification'
        '400':
          description: Bad request
        '500':
          description: Internal server error
```

## Характеристики стиля

### Преимущества:
- ✅ Простота реализации
- ✅ Прямой контроль потока выполнения
- ✅ Синхронная обработка ошибок
- ✅ Легко отлаживать и тестировать

### Недостатки:
- ❌ Тесная связанность сервисов
- ❌ Зависимость от доступности всех сервисов
- ❌ Нет асинхронности - долгое выполнение блокирует клиента
- ❌ Нет возможности повторной обработки при сбоях
- ❌ Сложность масштабирования при высокой нагрузке

## Особенности реализации

1. **Транзакции:** Order Service использует транзакцию PostgreSQL для обеспечения целостности данных заказа
2. **Обработка ошибок:** При ошибке списания средств заказ все равно создается со статусом `failed`
3. **Асинхронность уведомлений:** Отправка уведомлений не блокирует создание заказа (ошибка не прерывает процесс)

