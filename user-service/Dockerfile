FROM node:18-alpine

WORKDIR /app

# Копируем package.json и package-lock.json (если есть)
COPY package*.json ./

# Устанавливаем зависимости
RUN npm install

# Копируем остальные файлы приложения
COPY . .

# Создаем точку входа для выполнения SQL схемы (опционально)
# Можно запустить schema.sql через init скрипт или вручную

EXPOSE 3001

CMD ["npm", "start"]

