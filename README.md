# Инструкция по установке приложения

## Установка в Kubernetes (через Helm)

### Подготовка

Перед установкой в Kubernetes необходимо собрать Docker образы:

```bash
docker-compose build
```

### Namespace

Приложение устанавливается в namespace **`otus-dz8`**.

Если namespace уже существует и нужно переустановить приложение:

```bash
# Удаление существующего release
helm uninstall otus-dz8 --namespace otus-dz8 --ignore-not-found

# Удаление namespace
kubectl delete namespace otus-dz8
```

### Команда установки

```bash
helm install otus-dz8 ./helm/otus-dz8 --namespace otus-dz8 --create-namespace
```

**Примечание:** Helm-чарт настроен на использование локальных Docker образов с `imagePullPolicy: Never`. Образы должны быть собраны локально перед установкой.

### Проверка установки

```bash
# Проверка статуса
kubectl get pods -n otus-dz8
kubectl get services -n otus-dz8

# Проверка логов
kubectl logs -f deployment/user-service -n otus-dz8
```

### Обновление

Если нужно обновить уже установленное приложение:

```bash
# Пересобрать образы при необходимости
docker-compose build

# Обновить Helm release
helm upgrade otus-dz8 ./helm/otus-dz8 --namespace otus-dz8
```

### Удаление

```bash
helm uninstall otus-dz8 --namespace otus-dz8
```

## Установка через Docker Compose (для разработки)

```bash
docker-compose up -d
```

## Запуск тестов API через Newman

### Установка Newman

Newman - это инструмент командной строки для запуска Postman коллекций.

**Windows (PowerShell):**
```powershell
npm install -g newman
```

**Linux/Mac:**
```bash
npm install -g newman
```

### Доступ к сервисам в Kubernetes

Сервисы настроены с типом `LoadBalancer` и доступны напрямую через домен `arch.homework` на портах:
- `http://arch.homework:3001` - user-service
- `http://arch.homework:3002` - order-service
- `http://arch.homework:3003` - billing-service
- `http://arch.homework:3004` - notification-service

В Docker Desktop Kubernetes LoadBalancer сервисы доступны через localhost на указанных портах.

### Запуск тестов

Для запуска тестов через Newman используйте домен `arch.homework`:

```bash
newman run postman_collection.json
```

Коллекция Postman уже настроена с переменной `baseUrl` со значением `http://arch.homework`.

### Дополнительные опции Newman

```bash
# С подробным выводом
newman run postman_collection.json -v

# С выводом в HTML отчет
newman run postman_collection.json -r html --reporter-html-export report.html

# С выводом в JSON отчет
newman run postman_collection.json -r json --reporter-json-export report.json

# С таймаутом запросов (в миллисекундах)
newman run postman_collection.json --timeout-request 30000
```

### Пример полного запуска для Kubernetes

После установки приложения через Helm сервисы будут доступны автоматически:

```bash
# 1. Установить приложение (если еще не установлено)
helm install otus-dz8 ./helm/otus-dz8 --namespace otus-dz8 --create-namespace

# 2. Дождаться готовности всех подов
kubectl wait --for=condition=ready pod --all -n otus-dz8 --timeout=300s

# 3. Запустить тесты
newman run postman_collection.json
```

