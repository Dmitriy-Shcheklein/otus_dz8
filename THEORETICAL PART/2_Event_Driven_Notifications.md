# 2. Событийное взаимодействие с брокером сообщений для нотификаций

## Описание

Данный стиль использует гибридный подход: синхронные HTTP запросы для критичных операций (списание средств) и асинхронные события через брокер сообщений для уведомлений. Order Service вызывает Billing Service через HTTP, а уведомления отправляются через Message Broker.

## Sequence диаграмма

```mermaid
sequenceDiagram
    participant Client
    participant OrderService as Order Service
    participant OrderDB as Order DB
    participant BillingService as Billing Service
    participant BillingDB as Billing DB
    participant MessageBroker as Message Broker<br/>(RabbitMQ/Kafka)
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
    
    OrderService->>OrderDB: UPDATE orders SET status, account_id
    OrderDB-->>OrderService: order updated
    OrderService->>OrderDB: COMMIT
    OrderDB-->>OrderService: committed
    
    OrderService-->>Client: 201 Created {order}
    deactivate OrderService
    
    Note over OrderService,MessageBroker: Асинхронная отправка уведомления
    
    OrderService->>MessageBroker: Publish Event<br/>order.payment.completed<br/>{order_id, payment_result}
    activate MessageBroker
    MessageBroker->>NotificationService: Subscribe Event<br/>order.payment.completed
    activate NotificationService
    NotificationService->>NotificationDB: INSERT INTO notifications
    NotificationDB-->>NotificationService: notification_id
    deactivate NotificationService
    deactivate MessageBroker
```

## API Описание (IDL)

### Order Service API

#### POST /api/orders

**Описание:** Создание нового заказа с автоматическим списанием средств. Уведомление отправляется асинхронно через брокер сообщений.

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
      description: Creates order with synchronous payment processing and asynchronous notification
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

**Описание:** Списывание средств с баланса аккаунта пользователя (синхронное HTTP взаимодействие).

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

### Event Schema (Message Broker)

#### Event: order.payment.completed

**Описание:** Событие публикуется в брокер сообщений после завершения обработки заказа.

**Topic/Queue:** `order.payment.completed`

**Message Schema:**
```json
{
  "event_type": "order.payment.completed",
  "event_id": "evt_123456789",
  "timestamp": "2025-11-04T19:00:00Z",
  "data": {
    "order_id": 789,
    "user_id": 456,
    "product_id": 123,
    "price": 99.99,
    "payment_result": "success",
    "account_id": 101,
    "status": "success"
  }
}
```

**Avro Schema:**
```json
{
  "type": "record",
  "name": "OrderPaymentCompleted",
  "namespace": "com.otus.events",
  "fields": [
    {
      "name": "event_type",
      "type": "string"
    },
    {
      "name": "event_id",
      "type": "string"
    },
    {
      "name": "timestamp",
      "type": "string"
    },
    {
      "name": "data",
      "type": {
        "type": "record",
        "name": "OrderPaymentData",
        "fields": [
          {"name": "order_id", "type": "int"},
          {"name": "user_id", "type": "int"},
          {"name": "product_id", "type": "int"},
          {"name": "price", "type": "double"},
          {"name": "payment_result", "type": "string"},
          {"name": "account_id", "type": ["null", "int"]},
          {"name": "status", "type": "string"}
        ]
      }
    }
  ]
}
```

**Protocol Buffer:**
```protobuf
syntax = "proto3";

package com.otus.events;

message OrderPaymentCompleted {
  string event_type = 1;
  string event_id = 2;
  string timestamp = 3;
  OrderPaymentData data = 4;
}

message OrderPaymentData {
  int32 order_id = 1;
  int32 user_id = 2;
  int32 product_id = 3;
  double price = 4;
  string payment_result = 5;
  int32 account_id = 6;
  string status = 7;
}
```

### Notification Service Event Consumer

**Описание:** Notification Service подписывается на события `order.payment.completed` из брокера сообщений.

**Consumer API:**
- **Topic/Queue:** `order.payment.completed`
- **Consumer Group:** `notification-service-group`
- **Processing:** Асинхронная обработка событий

**Обработка события:**
```javascript
// Псевдокод обработки события
async function handleOrderPaymentCompleted(event) {
  const { order_id, payment_result } = event.data;
  
  // Сохранение уведомления в БД
  await db.query(
    'INSERT INTO notifications (order_id, payment_result) VALUES ($1, $2)',
    [order_id, payment_result]
  );
}
```

## Характеристики стиля

### Преимущества:
- ✅ Разделение критичных (HTTP) и некритичных (события) операций
- ✅ Асинхронная обработка уведомлений не блокирует основной поток
- ✅ Улучшенная производительность для клиента
- ✅ Возможность повторной обработки событий
- ✅ Масштабируемость Notification Service независимо

### Недостатки:
- ❌ Сложность архитектуры (HTTP + Event Broker)
- ❌ Необходимость управления брокером сообщений
- ❌ Eventual consistency для уведомлений
- ❌ Сложность отладки асинхронных процессов
- ❌ Необходимость обработки дубликатов событий

## Особенности реализации

1. **Гибридный подход:** Критичные операции (списание средств) выполняются синхронно через HTTP, некритичные (уведомления) - асинхронно через события
2. **Eventual Consistency:** Уведомления могут быть обработаны с задержкой, но это не критично для бизнес-логики
3. **Idempotency:** Notification Service должен обрабатывать дубликаты событий идемпотентно
4. **Dead Letter Queue:** Необходимо настроить обработку необработанных событий

