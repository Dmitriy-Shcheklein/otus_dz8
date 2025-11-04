# 3. Event Collaboration стиль взаимодействия с брокером сообщений

## Описание

Данный стиль использует полностью событийное взаимодействие через брокер сообщений. Все сервисы взаимодействуют через события, что обеспечивает полную асинхронность и слабую связанность. Order Service публикует событие создания заказа, Billing Service подписывается на него и обрабатывает платеж, затем публикует событие результата, на которое подписываются Order Service и Notification Service.

## Sequence диаграмма

```mermaid
sequenceDiagram
    participant Client
    participant OrderService as Order Service
    participant OrderDB as Order DB
    participant MessageBroker as Message Broker<br/>(RabbitMQ/Kafka)
    participant BillingService as Billing Service
    participant BillingDB as Billing DB
    participant NotificationService as Notification Service
    participant NotificationDB as Notification DB

    Client->>OrderService: POST /api/orders<br/>{product_id, user_id, price}
    activate OrderService
    
    OrderService->>OrderDB: BEGIN TRANSACTION
    OrderService->>OrderDB: INSERT INTO orders<br/>(status: pending)
    OrderDB-->>OrderService: order_id
    OrderService->>OrderDB: COMMIT
    OrderDB-->>OrderService: committed
    
    OrderService-->>Client: 202 Accepted {order_id}
    deactivate OrderService
    
    Note over OrderService,MessageBroker: Асинхронная обработка через события
    
    OrderService->>MessageBroker: Publish Event<br/>order.created<br/>{order_id, user_id, amount}
    activate MessageBroker
    
    MessageBroker->>BillingService: Subscribe Event<br/>order.created
    activate BillingService
    BillingService->>BillingDB: BEGIN TRANSACTION
    BillingService->>BillingDB: SELECT balance WHERE user_id
    BillingDB-->>BillingService: account data
    
    alt Баланс достаточен
        BillingService->>BillingDB: UPDATE balance SET balance = balance - amount
        BillingDB-->>BillingService: account updated
        BillingService->>BillingDB: COMMIT
        BillingService->>MessageBroker: Publish Event<br/>payment.succeeded<br/>{order_id, account_id, amount}
        Note over BillingService: payment_result = 'success'
    else Баланс недостаточен
        BillingService->>BillingDB: ROLLBACK
        BillingService->>MessageBroker: Publish Event<br/>payment.failed<br/>{order_id, reason}
        Note over BillingService: payment_result = 'failed'
    end
    deactivate BillingService
    
    MessageBroker->>OrderService: Subscribe Event<br/>payment.succeeded / payment.failed
    activate OrderService
    OrderService->>OrderDB: BEGIN TRANSACTION
    OrderService->>OrderDB: UPDATE orders SET status, account_id
    OrderDB-->>OrderService: order updated
    OrderService->>OrderDB: COMMIT
    OrderService->>MessageBroker: Publish Event<br/>order.payment.completed<br/>{order_id, payment_result, status}
    deactivate OrderService
    
    MessageBroker->>NotificationService: Subscribe Event<br/>order.payment.completed
    activate NotificationService
    NotificationService->>NotificationDB: INSERT INTO notifications<br/>{order_id, payment_result}
    NotificationDB-->>NotificationService: notification_id
    deactivate NotificationService
    
    deactivate MessageBroker
```

## API Описание (IDL)

### Order Service API

#### POST /api/orders

**Описание:** Создание нового заказа с асинхронной обработкой через события. Возвращает немедленный ответ с принятием заказа.

**Request:**
```json
{
  "product_id": 123,
  "user_id": 456,
  "price": 99.99
}
```

**Response (202 Accepted):**
```json
{
  "message": "Order accepted for processing",
  "order": {
    "id": 789,
    "product_id": 123,
    "user_id": 456,
    "price": 99.99,
    "status": "pending",
    "created_at": "2025-11-04T19:00:00Z"
  }
}
```

**OpenAPI Specification:**
```yaml
paths:
  /api/orders:
    post:
      summary: Create a new order
      description: Creates order and accepts it for asynchronous processing via events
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
        '202':
          description: Order accepted for processing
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
        '500':
          description: Internal server error
```

### Event Schema (Message Broker)

#### Event 1: order.created

**Описание:** Событие публикуется Order Service после создания заказа.

**Topic/Queue:** `order.created`

**Message Schema:**
```json
{
  "event_type": "order.created",
  "event_id": "evt_123456789",
  "timestamp": "2025-11-04T19:00:00Z",
  "data": {
    "order_id": 789,
    "user_id": 456,
    "product_id": 123,
    "price": 99.99
  }
}
```

**Avro Schema:**
```json
{
  "type": "record",
  "name": "OrderCreated",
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
        "name": "OrderCreatedData",
        "fields": [
          {"name": "order_id", "type": "int"},
          {"name": "user_id", "type": "int"},
          {"name": "product_id", "type": "int"},
          {"name": "price", "type": "double"}
        ]
      }
    }
  ]
}
```

#### Event 2: payment.succeeded

**Описание:** Событие публикуется Billing Service после успешного списания средств.

**Topic/Queue:** `payment.succeeded`

**Message Schema:**
```json
{
  "event_type": "payment.succeeded",
  "event_id": "evt_987654321",
  "timestamp": "2025-11-04T19:00:01Z",
  "data": {
    "order_id": 789,
    "user_id": 456,
    "account_id": 101,
    "amount": 99.99,
    "new_balance": 50.01
  }
}
```

#### Event 3: payment.failed

**Описание:** Событие публикуется Billing Service при неудачном списании средств.

**Topic/Queue:** `payment.failed`

**Message Schema:**
```json
{
  "event_type": "payment.failed",
  "event_id": "evt_987654322",
  "timestamp": "2025-11-04T19:00:01Z",
  "data": {
    "order_id": 789,
    "user_id": 456,
    "reason": "insufficient_balance",
    "current_balance": 50.00,
    "required_amount": 99.99
  }
}
```

#### Event 4: order.payment.completed

**Описание:** Событие публикуется Order Service после обновления статуса заказа.

**Topic/Queue:** `order.payment.completed`

**Message Schema:**
```json
{
  "event_type": "order.payment.completed",
  "event_id": "evt_111222333",
  "timestamp": "2025-11-04T19:00:02Z",
  "data": {
    "order_id": 789,
    "user_id": 456,
    "product_id": 123,
    "payment_result": "success",
    "status": "success",
    "account_id": 101
  }
}
```
## Характеристики стиля

### Преимущества:
- ✅ Полная слабая связанность сервисов
- ✅ Полная асинхронность - клиент получает быстрый ответ
- ✅ Масштабируемость - каждый сервис масштабируется независимо
- ✅ Отказоустойчивость - события могут быть обработаны позже
- ✅ Возможность добавления новых подписчиков без изменения существующих сервисов
- ✅ Event sourcing готовность

### Недостатки:
- ❌ Высокая сложность архитектуры
- ❌ Eventual consistency - данные могут быть неконсистентны в течение времени
- ❌ Сложность отладки распределенных транзакций
- ❌ Необходимость обработки дубликатов событий
- ❌ Необходимость управления состоянием через события
- ❌ Сложность обеспечения транзакционности между сервисами

## Особенности реализации

1. **Event Sourcing:** Все изменения состояния происходят через события
2. **Saga Pattern:** Распределенная транзакция реализуется через последовательность событий
3. **Idempotency:** Все обработчики событий должны быть идемпотентными
4. **Event Ordering:** Необходимо обеспечить порядок обработки событий для одного заказа
5. **Compensation:** При ошибках необходимо реализовать компенсирующие действия через события
6. **Dead Letter Queue:** Настройка обработки необработанных событий

Для зрелого решения этот вариант является самым адекватным, так как позволяет более надежно и гибко организовать взаимодействие с клиентом, но сложность системы значительно возрастает

Соответственно на этам MVP стоит рассмотреть вариант более простой реализации, например на http запросах c дальнейшей трансформации архитертуры на событийную модель

