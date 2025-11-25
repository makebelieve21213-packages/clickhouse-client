# Changelog

Все значимые изменения в этом проекте будут документироваться в этом файле.

Формат основан на [Keep a Changelog](https://keepachangelog.com/ru/1.0.0/),
и этот проект придерживается [Semantic Versioning](https://semver.org/lang/ru/).

## [1.0.1] - 2025-11-25

### Изменено
- Переименован пакет с `@packages/clickhouse-client` на `@makebelieve21213-packages/clickhouse-client`

## [1.0.0] - 2025-11-25

### Добавлено
- Базовая функциональность ClickHouse клиента для NestJS
- NestJS модуль `ClickhouseClientModule` с поддержкой `forRootAsync`
- Сервис `ClickhouseClientService` для работы с ClickHouse базой данных
- Поддержка основных методов работы с базой данных:
  - `exec()` - выполнение SQL команд (CREATE, INSERT, UPDATE, DELETE, ALTER) с поддержкой множественных команд
  - `query<T>()` - выполнение SELECT запросов с типизированным результатом (всегда JSON формат)
  - `insert<T>()` - массовая вставка объектов в JSONEachRow формате с автоматической фильтрацией null/undefined
  - `get client()` - прямой доступ к клиенту ClickHouse (singleton)
- Поддержка миграций через `clickhouse-migrations`
- Singleton паттерн для эффективного использования ресурсов
- Graceful shutdown при завершении приложения
- Параметризованные запросы для безопасности (формат {param:Type})
- Автоматическое разбиение множественных SQL команд по точкам с запятой
- Полная типизация TypeScript с экспортируемыми типами
- 100% покрытие тестами
- Обработка ошибок с детальным логированием
- Интеграция с `@packages/logger`

### Документация
- Подробный README с примерами использования
- llms.txt для контекста ИИ агентов
- Инструкции по развертыванию в Docker
- Руководство по внесению вклада (CONTRIBUTING.md)
