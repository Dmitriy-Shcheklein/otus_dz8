# User Service

Сервис для управления пользователями.

## Установка

```bash
npm install
```

## Настройка базы данных

1. Создайте базу данных PostgreSQL:
```sql
CREATE DATABASE users_db;
```

2. Запустите схему:
```bash
psql -U postgres -d users_db -f schema.sql
```

Или вручную выполните SQL из файла `schema.sql`.

## Настройка окружения

Скопируйте `.env.example` в `.env` и настройте переменные окружения:

```bash
cp .env.example .env
```

## Запуск

```bash
npm start
```

Для разработки с автоперезагрузкой:
```bash
npm run dev
```

## API Endpoints

### POST /api/users

Создание нового пользователя.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Success Response (201):**
```json
{
  "message": "User created successfully",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "created_at": "2025-11-04T16:00:00.000Z"
  }
}
```

**Error Responses:**
- `400` - Отсутствуют обязательные поля или неверный формат email
- `409` - Пользователь с таким email уже существует
- `500` - Внутренняя ошибка сервера

### GET /health

Проверка работоспособности сервиса.

**Response:**
```json
{
  "status": "ok",
  "service": "user-service"
}
```

