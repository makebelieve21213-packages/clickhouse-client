import { ClickhouseClientModule, ClickhouseClientService } from "src/index";
import ClickhouseClientModuleDirect from "src/main/clickhouse.module";
import ClickhouseClientServiceDirect from "src/main/clickhouse.service";
import ClickhouseBackupService from "src/main/services/clickhouse-backup.service";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseDdlService from "src/main/services/clickhouse-ddl.service";
import ClickhouseInsertService from "src/main/services/clickhouse-insert.service";
import ClickhouseQueryService from "src/main/services/clickhouse-query.service";
import ClickhouseTableService from "src/main/services/clickhouse-table.service";

import type { ClickHouseClient } from "@clickhouse/client";
import type { LoggerService } from "@makebelieve21213-packages/logger";
import type { ClickhouseConfig } from "src/types/clickhouse.config";

// Мокаем @clickhouse/client чтобы не создавать реальное подключение
jest.mock("@clickhouse/client", () => ({
	createClient: jest.fn(() => ({
		exec: jest.fn().mockResolvedValue(undefined),
		query: jest.fn().mockResolvedValue({
			json: jest.fn().mockResolvedValue({ data: [] }),
		}),
		insert: jest.fn().mockResolvedValue(undefined),
		close: jest.fn().mockResolvedValue(undefined),
	})),
}));

function createService(config: ClickhouseConfig, logger: LoggerService): ClickhouseClientService {
	const connectionService = new ClickhouseConnectionService(config, logger);
	const queryService = new ClickhouseQueryService(connectionService);
	const insertService = new ClickhouseInsertService(connectionService);
	const tableService = new ClickhouseTableService(connectionService, queryService);
	const ddlService = new ClickhouseDdlService(connectionService);
	const backupService = new ClickhouseBackupService(connectionService, queryService);
	return new ClickhouseClientService(
		connectionService,
		queryService,
		insertService,
		tableService,
		ddlService,
		backupService
	);
}

describe("ClickHouse Client Package Exports", () => {
	describe("Экспорты модулей", () => {
		it("должен экспортировать ClickhouseClientModule", () => {
			expect(ClickhouseClientModule).toBeDefined();
			expect(typeof ClickhouseClientModule).toBe("function");
			expect(ClickhouseClientModule.name).toBe("ClickhouseClientModule");
		});

		it("должен экспортировать ClickhouseClientService", () => {
			expect(ClickhouseClientService).toBeDefined();
			expect(typeof ClickhouseClientService).toBe("function");
			expect(ClickhouseClientService.name).toBe("ClickhouseClientService");
		});

		it("ClickhouseClientModule из index.ts должен быть тем же, что и из модуля", () => {
			expect(ClickhouseClientModule).toBe(ClickhouseClientModuleDirect);
		});

		it("ClickhouseClientService из index.ts должен быть тем же, что и из сервиса", () => {
			expect(ClickhouseClientService).toBe(ClickhouseClientServiceDirect);
		});

		it("должен экспортировать все необходимые элементы из пакета", () => {
			// Проверяем, что index.ts экспортирует именно то, что нужно
			const indexExports = require("src/index");

			expect(indexExports).toHaveProperty("ClickhouseClientModule");
			expect(indexExports).toHaveProperty("ClickhouseClientService");
			expect(indexExports).toHaveProperty("ClickhouseError");
			expect(indexExports).toHaveProperty("ClickhouseConnectionError");
			expect(indexExports).toHaveProperty("ClickhouseQueryError");
			expect(indexExports).toHaveProperty("ClickhouseTimeoutError");
			expect(indexExports).toHaveProperty("ClickhouseConfigError");
			expect(indexExports).toHaveProperty("ClickhouseMetricsInterceptor");
			expect(indexExports).toHaveProperty("withRetry");
			expect(indexExports).toHaveProperty("DEFAULT_RETRY_OPTIONS");
			expect(indexExports).toHaveProperty("getMigrationStatusFromMigrationsTable");
			expect(indexExports).toHaveProperty("getMigrationFiles");
			expect(Object.keys(indexExports).length).toBeGreaterThanOrEqual(12);
		});
	});

	describe("ClickhouseClientService", () => {
		let service: ClickhouseClientService;
		let mockLoggerService: jest.Mocked<LoggerService>;
		const testConfig: ClickhouseConfig = {
			url: "http://localhost:8123",
			username: "test_user",
			password: "test_password",
			database: "test_db",
		};

		beforeEach(() => {
			ClickhouseConnectionService.client = undefined;

			// Создаем мок LoggerService
			mockLoggerService = {
				setContext: jest.fn(),
				info: jest.fn(),
				log: jest.fn(),
				error: jest.fn(),
				warn: jest.fn(),
			} as unknown as jest.Mocked<LoggerService>;

			service = createService(testConfig, mockLoggerService);
		});

		it("должен создаваться без ошибок", () => {
			expect(service).toBeDefined();
			expect(service).toBeInstanceOf(ClickhouseClientService);
		});

		it("должен вызывать setContext в конструкторе", () => {
			expect(mockLoggerService.setContext).toHaveBeenCalledWith("ClickhouseConnectionService");
		});

		it("должен получать конфигурацию через DI", () => {
			expect(service.clickhouseConfig).toEqual(testConfig);
		});

		it("должен иметь метод exec", () => {
			expect(typeof service.exec).toBe("function");
		});

		it("должен иметь метод query", () => {
			expect(typeof service.query).toBe("function");
		});

		it("должен иметь метод insert", () => {
			expect(typeof service.insert).toBe("function");
		});

		it("должен реализовывать OnModuleInit", () => {
			expect(typeof service.onModuleInit).toBe("function");
		});

		it("должен реализовывать OnModuleDestroy", () => {
			expect(typeof service.onModuleDestroy).toBe("function");
		});

		describe("Методы сервиса", () => {
			let mockClient: {
				exec: jest.Mock;
				query: jest.Mock;
				insert: jest.Mock;
				close: jest.Mock;
			};

			beforeEach(() => {
				// Мокаем ClickHouse клиент
				mockClient = {
					exec: jest.fn().mockResolvedValue(undefined),
					query: jest.fn().mockResolvedValue({
						json: jest.fn().mockResolvedValue({ data: [] }),
					}),
					insert: jest.fn().mockResolvedValue(undefined),
					close: jest.fn().mockResolvedValue(undefined),
				};

				// Устанавливаем мок клиента через прямое присвоение к статическому свойству
				ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
			});

			afterEach(() => {
				ClickhouseConnectionService.client = undefined;
			});

			it("exec должен разбивать SQL по точке с запятой", async () => {
				const sql = "CREATE TABLE test (id Int32); INSERT INTO test VALUES (1);";

				await service.exec(sql);

				expect(mockClient.exec).toHaveBeenCalledTimes(2);
				expect(mockClient.exec).toHaveBeenNthCalledWith(1, {
					query: "CREATE TABLE test (id Int32)",
					query_params: undefined,
				});
				expect(mockClient.exec).toHaveBeenNthCalledWith(2, {
					query: "INSERT INTO test VALUES (1)",
					query_params: undefined,
				});
			});

			it("exec должен передавать параметры", async () => {
				const sql = "INSERT INTO test VALUES ({id:Int32})";
				const params = { id: 123 };

				await service.exec(sql, params);

				expect(mockClient.exec).toHaveBeenCalledWith({
					query: sql,
					query_params: params,
				});
			});

			it("exec должен игнорировать пустые запросы", async () => {
				const sql = "CREATE TABLE test (id Int32); ; ;INSERT INTO test VALUES (1); ";

				await service.exec(sql);

				expect(mockClient.exec).toHaveBeenCalledTimes(2);
				expect(mockClient.exec).toHaveBeenNthCalledWith(1, {
					query: "CREATE TABLE test (id Int32)",
					query_params: undefined,
				});
				expect(mockClient.exec).toHaveBeenNthCalledWith(2, {
					query: "INSERT INTO test VALUES (1)",
					query_params: undefined,
				});
			});

			it("query должен возвращать данные в правильном формате", async () => {
				const mockData = [{ id: 1, name: "test" }];
				mockClient.query.mockResolvedValue({
					json: jest.fn().mockResolvedValue({ data: mockData }),
				});

				const result = await service.query("SELECT * FROM test");

				expect(result).toEqual(mockData);
				expect(mockClient.query).toHaveBeenCalledWith({
					query: "SELECT * FROM test",
					format: "JSON",
					query_params: undefined,
				});
			});

			it("query должен передавать параметры", async () => {
				const params = { limit: 10 };

				await service.query("SELECT * FROM test LIMIT {limit:Int32}", params);

				expect(mockClient.query).toHaveBeenCalledWith({
					query: "SELECT * FROM test LIMIT {limit:Int32}",
					format: "JSON",
					query_params: params,
				});
			});

			it("query должен корректно парсить JSON ответ", async () => {
				const mockData = [
					{ id: 1, name: "test" },
					{ id: 2, name: "test2" },
				];
				const mockJsonFunction = jest.fn().mockResolvedValue({ data: mockData });
				mockClient.query.mockResolvedValue({
					json: mockJsonFunction,
				});

				const result = await service.query<{
					id: number;
					name: string;
				}>("SELECT * FROM test");

				expect(result).toEqual(mockData);
				expect(mockJsonFunction).toHaveBeenCalled();
			});

			it("insert должен фильтровать null и undefined значения", async () => {
				const data = [
					{ id: 1, name: "test1" },
					null,
					{ id: 2, name: "test2" },
					undefined,
					{ id: 3, name: "test3" },
				];

				await service.insert("test_table", data);

				expect(mockClient.insert).toHaveBeenCalledWith({
					table: "test_table",
					format: "JSONEachRow",
					values: [
						{ id: 1, name: "test1" },
						{ id: 2, name: "test2" },
						{ id: 3, name: "test3" },
					],
				});
			});

			it("insert должен работать с пустым массивом", async () => {
				await service.insert("test_table", []);

				expect(mockClient.insert).toHaveBeenCalledWith({
					table: "test_table",
					format: "JSONEachRow",
					values: [],
				});
			});

			it("insert должен работать с массивом без null/undefined", async () => {
				const data = [
					{ id: 1, name: "test1" },
					{ id: 2, name: "test2" },
				];

				await service.insert("test_table", data);

				expect(mockClient.insert).toHaveBeenCalledWith({
					table: "test_table",
					format: "JSONEachRow",
					values: data,
				});
			});
		});

		describe("Жизненный цикл модуля", () => {
			let createClientSpy: jest.Mock;

			beforeEach(() => {
				ClickhouseConnectionService.client = undefined;

				// Получаем мок createClient и очищаем его счетчик
				const mockedClickhouseModule = jest.requireMock("@clickhouse/client");
				createClientSpy = mockedClickhouseModule.createClient;
				createClientSpy.mockClear();

				// Настраиваем мок для возврата клиента
				const mockClient = {
					exec: jest.fn(),
					query: jest.fn(),
					insert: jest.fn(),
					close: jest.fn(),
				};
				createClientSpy.mockReturnValue(mockClient);
			});

			it("onModuleInit должен создавать клиента только один раз", () => {
				service.onModuleInit();
				service.onModuleInit(); // Вызываем дважды

				expect(createClientSpy).toHaveBeenCalledTimes(1);
				expect(createClientSpy).toHaveBeenCalledWith(testConfig);
			});

			it("onModuleInit должен логировать запуск", () => {
				service.onModuleInit();

				expect(mockLoggerService.log).toHaveBeenCalledWith("Starting Clickhouse client");
			});
		});
	});
});
