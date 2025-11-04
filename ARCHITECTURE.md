# Схема взаимодействия сервисов

```mermaid
flowchart TD
    %% Уровень клиента
    Client[Клиент/API Gateway]
    
    %% Уровень сервисов - расположены горизонтально
    subgraph Services[" "]
        direction LR
        US[User Service<br/>:3001]
        OS[Order Service<br/>:3002]
        BS[Billing Service<br/>:3003]
        NS[Notification Service<br/>:3004]
    end
    
    %% Уровень баз данных
    subgraph Databases[" "]
        direction LR
        USDB[(users_db)]
        OSDB[(orders_db)]
        BSDB[(billing_db)]
        NSDB[(notifications_db)]
    end
    
    %% Связи от клиента к сервисам
    Client -->|POST /api/users| US
    Client -->|POST /api/orders| OS
    Client -->|POST /api/accounts/deposit<br/>GET /api/accounts/user/:id| BS
    Client -->|GET /api/notifications/order/:id| NS
    
    %% Связи сервисов с базами данных
    US -.->|Read/Write| USDB
    OS -.->|Read/Write| OSDB
    BS -.->|Read/Write| BSDB
    NS -.->|Read/Write| NSDB
    
    %% Межсервисное взаимодействие
    US -->|POST /api/accounts<br/>создание аккаунта| BS
    OS -->|POST /api/accounts/withdraw<br/>списание средств| BS
    OS -->|POST /api/notifications<br/>отправка уведомления| NS
    
    %% Стили
    style Client fill:#2196F3,color:#fff,stroke:#1976D2,stroke-width:2px
    style US fill:#E3F2FD,color:#000,stroke:#1976D2,stroke-width:2px
    style OS fill:#E8F5E9,color:#000,stroke:#388E3C,stroke-width:2px
    style BS fill:#FFF3E0,color:#000,stroke:#F57C00,stroke-width:2px
    style NS fill:#FCE4EC,color:#000,stroke:#C2185B,stroke-width:2px
    style USDB fill:#F3E5F5,color:#000,stroke:#7B1FA2,stroke-width:2px
    style OSDB fill:#F3E5F5,color:#000,stroke:#7B1FA2,stroke-width:2px
    style BSDB fill:#F3E5F5,color:#000,stroke:#7B1FA2,stroke-width:2px
    style NSDB fill:#F3E5F5,color:#000,stroke:#7B1FA2,stroke-width:2px
```
