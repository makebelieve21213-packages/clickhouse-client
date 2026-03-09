import * as fs from "fs";

import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseClientService from "src/main/clickhouse.service";
import ClickhouseBackupService from "src/main/services/clickhouse-backup.service";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseDdlService from "src/main/services/clickhouse-ddl.service";
import ClickhouseInsertService from "src/main/services/clickhouse-insert.service";
import ClickhouseQueryService from "src/main/services/clickhouse-query.service";
import ClickhouseTableService from "src/main/services/clickhouse-table.service";

import type { ClickHouseClient } from "@clickhouse/client";
import type { LoggerService } from "@makebelieve21213-packages/logger";
import type { ClickhouseConfig } from "src/types/clickhouse.config";

jest.mock("fs");
jest.mock("path");

// Мокаем @clickhouse/client (ping нужен для clickhouse-migrations)
const mockClient = {
	exec: jest.fn(),
	query: jest.fn(),
	insert: jest.fn(),
	close: jest.fn(),
	ping: jest.fn(),
};

// Мокаем модуль перед использованием
jest.mock("@clickhouse/client", () => ({
	createClient: jest.fn(() => ({
		exec: jest.fn(),
		query: jest.fn(),
		insert: jest.fn(),
		close: jest.fn(),
		ping: jest.fn(),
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

describe("ClickhouseClientService", () => {
	let service: ClickhouseClientService;
	let mockLoggerService: jest.Mocked<LoggerService>;
	let mockProcessOn: jest.SpyInstance;
	let mockProcessExit: jest.SpyInstance;

	// Получаем доступ к замоканному createClient
	const mockedClickhouseModule = jest.requireMock("@clickhouse/client");
	const mockedCreateClient = mockedClickhouseModule.createClient;

	// Тестовая конфигурация
	const testConfig = {
		url: "http://localhost:8123",
		username: "test_user",
		password: "test_password",
		database: "test_db",
	};

	beforeEach(() => {
		// Очищаем статический клиент
		ClickhouseConnectionService.client = undefined;

		// Создаем моки
		mockLoggerService = {
			setContext: jest.fn(),
			log: jest.fn(),
			info: jest.fn(),
			warn: jest.fn(),
			error: jest.fn(),
		} as unknown as jest.Mocked<LoggerService>;

		// Мокаем process методы
		mockProcessOn = jest.spyOn(process, "on").mockImplementation(() => process);
		mockProcessExit = jest.spyOn(process, "exit").mockImplementation(() => {
			throw new Error("process.exit called");
		});

		// Очищаем моки
		jest.clearAllMocks();

		// Настраиваем мок createClient для возврата нашего mockClient
		mockedCreateClient.mockReturnValue(mockClient as unknown as ClickHouseClient);

		// Создаем сервис
		service = createService(testConfig, mockLoggerService);
	});

	afterEach(() => {
		// Восстанавливаем оригинальные методы
		mockProcessOn.mockRestore();
		mockProcessExit.mockRestore();

		// Очищаем статический клиент
		ClickhouseConnectionService.client = undefined;
	});

	describe("Конструктор", () => {
		it("должен правильно инициализироваться", () => {
			expect(service).toBeDefined();
			expect(service).toBeInstanceOf(ClickhouseClientService);
		});

		it("должен получать конфигурацию через DI", () => {
			expect(service.clickhouseConfig).toEqual(testConfig);
		});

		it("должен устанавливать контекст логгера", () => {
			expect(mockLoggerService.setContext).toHaveBeenCalledWith("ClickhouseConnectionService");
		});

		it("должен сохранять конфигурацию", () => {
			expect(service.clickhouseConfig).toEqual(testConfig);
		});

		it("должен использовать connectionService для работы с клиентом", () => {
			service.onModuleInit();
			expect(service.client).toBe(mockClient);
		});
	});

	describe("Геттер client", () => {
		it("должен возвращать undefined когда клиент не инициализирован", () => {
			expect(service.client).toBeUndefined();
		});

		it("должен возвращать клиента после инициализации", () => {
			service.onModuleInit();
			expect(service.client).toBe(mockClient);
		});
	});

	describe("onModuleInit", () => {
		it("должен создавать клиента при первом вызове", () => {
			service.onModuleInit();

			expect(mockedCreateClient).toHaveBeenCalledWith(testConfig);
			expect(mockLoggerService.log).toHaveBeenCalledWith("Starting Clickhouse client");
			expect(service.client).toBe(mockClient);
		});

		it("не должен создавать новый клиент при повторном вызове", () => {
			service.onModuleInit();
			service.onModuleInit();

			expect(mockedCreateClient).toHaveBeenCalledTimes(1);
			expect(mockLoggerService.log).toHaveBeenCalledTimes(1);
		});

		it("должен подписываться на сигналы процесса", () => {
			service.onModuleInit();

			expect(mockProcessOn).toHaveBeenCalledWith("SIGINT", expect.any(Function));
			expect(mockProcessOn).toHaveBeenCalledWith("SIGTERM", expect.any(Function));
		});

		it("должен использовать существующий клиент если он уже создан", () => {
			// Устанавливаем существующий клиент
			ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;

			const anotherService = createService(testConfig, mockLoggerService);
			anotherService.onModuleInit();

			expect(mockedCreateClient).not.toHaveBeenCalled();
		});

		it("должен использовать опциональные поля конфигурации", () => {
			const fullConfig = {
				...testConfig,
				request_timeout: 5000,
				compression: { request: true, response: true },
				max_open_connections: 10,
				application: "test-app",
				session_timeout: 60,
				keep_alive: true,
				settings: { max_threads: 4 },
			};

			const serviceWithFullConfig = createService(fullConfig, mockLoggerService);
			serviceWithFullConfig.onModuleInit();

			expect(mockedCreateClient).toHaveBeenCalledWith(
				expect.objectContaining({
					request_timeout: 5000,
					compression: { request: true, response: true },
					max_open_connections: 10,
					application: "test-app",
					session_timeout: 60,
					keep_alive: true,
					settings: { max_threads: 4 },
				})
			);
		});

		it("должен использовать keep_alive = false", () => {
			const configWithKeepAliveFalse = {
				...testConfig,
				keep_alive: false,
			};

			const serviceWithKeepAliveFalse = createService(configWithKeepAliveFalse, mockLoggerService);
			serviceWithKeepAliveFalse.onModuleInit();

			expect(mockedCreateClient).toHaveBeenCalledWith(
				expect.objectContaining({
					keep_alive: false,
				})
			);
		});
	});

	describe("onModuleDestroy", () => {
		beforeEach(() => {
			service.onModuleInit(); // Инициализируем клиента
		});

		it("должен логировать завершение работы", async () => {
			try {
				await service.onModuleDestroy();
			} catch {
				// Ожидаем ошибку от process.exit
			}

			expect(mockLoggerService.log).toHaveBeenCalledWith("Clickhouse client is closed");
		});

		it("должен вызывать shutdown", async () => {
			try {
				await service.onModuleDestroy();
			} catch {
				// Ожидаем ошибку от process.exit
			}

			expect(mockClient.close).toHaveBeenCalled();
			expect(mockProcessExit).toHaveBeenCalledWith(0);
		});
	});

	describe("shutdown", () => {
		beforeEach(() => {
			service.onModuleInit(); // Инициализируем клиента
		});

		it("должен закрывать клиента и завершать процесс", async () => {
			try {
				await service.onModuleDestroy();
			} catch (error) {
				// Ожидаем ошибку от process.exit
				expect((error as Error).message).toBe("process.exit called");
			}

			expect(mockClient.close).toHaveBeenCalled();
			expect(service.client).toBeUndefined();
			expect(mockProcessExit).toHaveBeenCalledWith(0);
		});

		it("должен обрабатывать ошибки при закрытии клиента", async () => {
			const closeError = new Error("Close failed");
			mockClient.close.mockRejectedValue(closeError);

			try {
				await service.onModuleDestroy();
			} catch (error) {
				expect((error as Error).message).toBe("Close failed");
			}

			expect(mockClient.close).toHaveBeenCalled();
		});
	});

	describe("exec", () => {
		beforeEach(() => {
			service.onModuleInit(); // Инициализируем клиента
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен выполнять простой SQL запрос", async () => {
			const sql = "CREATE TABLE test (id Int32)";

			await service.exec(sql);

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: sql,
				query_params: undefined,
			});
		});

		it("должен разбивать SQL по точке с запятой", async () => {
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

		it("должен игнорировать пустые запросы", async () => {
			const sql = "CREATE TABLE test (id Int32); ; ; INSERT INTO test VALUES (1); ";

			await service.exec(sql);

			expect(mockClient.exec).toHaveBeenCalledTimes(2);
		});

		it("должен передавать параметры", async () => {
			const sql = "INSERT INTO test VALUES ({id:Int32})";
			const params = { id: 123 };

			await service.exec(sql, params);

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: sql,
				query_params: params,
			});
		});

		it("должен обрабатывать ошибки выполнения", async () => {
			const sql = "INVALID SQL";
			const execError = new Error("SQL Error");
			mockClient.exec.mockRejectedValue(execError);

			await expect(service.exec(sql)).rejects.toThrow("SQL Error");
		});

		it("должен выполнять запросы последовательно", async () => {
			const sql = "CREATE TABLE test1 (id Int32); CREATE TABLE test2 (id Int32);";
			let callOrder = 0;

			mockClient.exec.mockImplementation(() => {
				callOrder++;
				return Promise.resolve();
			});

			await service.exec(sql);

			expect(mockClient.exec).toHaveBeenCalledTimes(2);
			expect(callOrder).toBe(2);
		});
	});

	describe("query", () => {
		beforeEach(() => {
			service.onModuleInit(); // Инициализируем клиента
		});

		it("должен выполнять SELECT запрос и возвращать данные", async () => {
			const mockData = [{ id: 1, name: "test" }];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM test");

			expect(mockClient.query).toHaveBeenCalledWith({
				query: "SELECT * FROM test",
				format: "JSON",
				query_params: undefined,
			});
			expect(result).toEqual(mockData);
		});

		it("должен передавать параметры запроса", async () => {
			const mockData = [{ id: 1 }];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);
			const params = { limit: 10 };

			await service.query("SELECT * FROM test LIMIT {limit:Int32}", params);

			expect(mockClient.query).toHaveBeenCalledWith({
				query: "SELECT * FROM test LIMIT {limit:Int32}",
				format: "JSON",
				query_params: params,
			});
		});

		it("должен работать с типизированными данными", async () => {
			interface TestRow {
				id: number;
				name: string;
			}

			const mockData: TestRow[] = [
				{ id: 1, name: "test1" },
				{ id: 2, name: "test2" },
			];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query<TestRow>("SELECT * FROM test");

			expect(result).toEqual(mockData);
			expect(result[0].id).toBe(1);
			expect(result[0].name).toBe("test1");
		});

		it("должен обрабатывать пустые результаты", async () => {
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: [] }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM empty_table");

			expect(result).toEqual([]);
		});

		it("должен обрабатывать ошибки запроса", async () => {
			const queryError = new Error("Query failed");
			mockClient.query.mockRejectedValue(queryError);

			await expect(service.query("INVALID SELECT")).rejects.toThrow("Query failed");
		});

		it("должен обрабатывать ошибки парсинга JSON", async () => {
			const mockResult = {
				json: jest.fn().mockRejectedValue(new Error("JSON parse error")),
			};
			mockClient.query.mockResolvedValue(mockResult);

			await expect(service.query("SELECT * FROM test")).rejects.toThrow("JSON parse error");
		});

		it("должен обрабатывать случай когда result?.json() возвращает null", async () => {
			const mockResult = {
				json: jest.fn().mockResolvedValue(null),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual([]);
		});

		it("должен обрабатывать случай когда result?.json() возвращает undefined", async () => {
			const mockResult = {
				json: jest.fn().mockResolvedValue(undefined),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual([]);
		});

		it("должен обрабатывать случай когда result равен null", async () => {
			mockClient.query.mockResolvedValue(null);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual([]);
		});

		it("должен обрабатывать случай когда result равен undefined", async () => {
			mockClient.query.mockResolvedValue(undefined);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual([]);
		});

		it("должен обрабатывать случай когда data равен null", async () => {
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: null }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual([]);
		});

		it("должен обрабатывать случай когда data равен undefined", async () => {
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: undefined }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual([]);
		});

		it("должен обрабатывать случай когда jsonResult является массивом напрямую", async () => {
			const mockData = [{ id: 1 }, { id: 2 }];
			const mockResult = {
				json: jest.fn().mockResolvedValue(mockData),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual(mockData);
		});

		it("должен обрабатывать случай когда jsonResult не массив и не имеет data", async () => {
			const mockResult = {
				json: jest.fn().mockResolvedValue({ other: "value" }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query("SELECT * FROM test");

			expect(result).toEqual([]);
		});
	});

	describe("insert", () => {
		beforeEach(() => {
			service.onModuleInit(); // Инициализируем клиента
			mockClient.insert.mockResolvedValue(undefined);
		});

		it("должен вставлять данные в таблицу", async () => {
			const tableName = "test_table";
			const rows = [
				{ id: 1, name: "test1" },
				{ id: 2, name: "test2" },
			];

			await service.insert(tableName, rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: tableName,
				format: "JSONEachRow",
				values: rows,
			});
		});

		it("должен фильтровать null и undefined значения", async () => {
			const tableName = "test_table";
			const rows = [
				{ id: 1, name: "test1" },
				null,
				{ id: 2, name: "test2" },
				undefined,
				{ id: 3, name: "test3" },
			];

			await service.insert(tableName, rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: tableName,
				format: "JSONEachRow",
				values: [
					{ id: 1, name: "test1" },
					{ id: 2, name: "test2" },
					{ id: 3, name: "test3" },
				],
			});
		});

		it("должен работать с пустым массивом", async () => {
			const tableName = "test_table";
			const rows: unknown[] = [];

			await service.insert(tableName, rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: tableName,
				format: "JSONEachRow",
				values: [],
			});
		});

		it("должен работать с массивом только из null/undefined", async () => {
			const tableName = "test_table";
			const rows = [null, undefined, null];

			await service.insert(tableName, rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: tableName,
				format: "JSONEachRow",
				values: [],
			});
		});

		it("должен работать с типизированными данными", async () => {
			interface TestRow {
				id: number;
				name: string;
				created_at?: Date;
			}

			const tableName = "test_table";
			const rows: TestRow[] = [
				{ id: 1, name: "test1", created_at: new Date() },
				{ id: 2, name: "test2" },
			];

			await service.insert(tableName, rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: tableName,
				format: "JSONEachRow",
				values: rows,
			});
		});

		it("должен обрабатывать ошибки вставки", async () => {
			const insertError = new Error("Insert failed");
			mockClient.insert.mockRejectedValue(insertError);

			await expect(service.insert("test_table", [{ id: 1 }])).rejects.toThrow("Insert failed");
		});
	});

	describe("Обработка ошибок", () => {
		it("должен выбрасывать ClickhouseError если клиент не инициализирован при exec", async () => {
			await expect(service.exec("SELECT 1")).rejects.toThrow(ClickhouseError);
			await expect(service.exec("SELECT 1")).rejects.toThrow("Clickhouse client is not initialized");
		});

		it("должен выбрасывать ClickhouseError если клиент не инициализирован при query", async () => {
			await expect(service.query("SELECT 1")).rejects.toThrow(ClickhouseError);
			await expect(service.query("SELECT 1")).rejects.toThrow("Clickhouse client is not initialized");
		});

		it("должен выбрасывать ClickhouseError если клиент не инициализирован при insert", async () => {
			await expect(service.insert("table", [{ id: 1 }])).rejects.toThrow(ClickhouseError);
			await expect(service.insert("table", [{ id: 1 }])).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("healthCheck", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен возвращать false если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;
			const result = await service.healthCheck();
			expect(result).toBe(false);
		});

		it("должен возвращать true если клиент работает", async () => {
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: [{ "1": 1 }] }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.healthCheck();
			expect(result).toBe(true);
			expect(mockClient.query).toHaveBeenCalledWith({
				query: "SELECT 1",
				format: "JSON",
			});
		});

		it("должен возвращать false если запрос не удался", async () => {
			mockClient.query.mockRejectedValue(new Error("Connection failed"));

			const result = await service.healthCheck();
			expect(result).toBe(false);
		});
	});

	describe("query с JSONEachRow форматом", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен обрабатывать JSONEachRow формат", async () => {
			const mockResult = {
				text: jest.fn().mockResolvedValue('{"id":1,"name":"test1"}\n{"id":2,"name":"test2"}\n'),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query<{ id: number; name: string }>(
				"SELECT * FROM test",
				undefined,
				"JSONEachRow"
			);

			expect(mockClient.query).toHaveBeenCalledWith({
				query: "SELECT * FROM test",
				format: "JSONEachRow",
				query_params: undefined,
			});
			expect(result).toEqual([
				{ id: 1, name: "test1" },
				{ id: 2, name: "test2" },
			]);
		});

		it("должен обрабатывать пустые строки в JSONEachRow", async () => {
			const mockResult = {
				text: jest.fn().mockResolvedValue('{"id":1}\n\n{"id":2}\n   \n'),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const result = await service.query<{ id: number }>(
				"SELECT * FROM test",
				undefined,
				"JSONEachRow"
			);

			expect(result).toEqual([{ id: 1 }, { id: 2 }]);
		});

		it("должен выбрасывать ошибку для CSV формата", async () => {
			const mockResult = {
				text: jest.fn().mockResolvedValue("id,name\n1,test"),
			};
			mockClient.query.mockResolvedValue(mockResult);

			try {
				await service.query("SELECT * FROM test", undefined, "CSV");
				expect(true).toBe(false);
			} catch (e) {
				expect(e).toBeInstanceOf(ClickhouseError);
				expect((e as ClickhouseError).message).toBe("Format CSV is not supported for query method");
			}
		});
	});

	describe("queryStream", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен обрабатывать поток данных", async () => {
			const mockStream = {
				stream: jest.fn().mockReturnValue(
					(async function* () {
						yield Buffer.from('{"id":1}\n');
						yield Buffer.from('{"id":2}\n');
					})()
				),
			};
			mockClient.query.mockResolvedValue(mockStream);

			const results: Array<{ id: number }> = [];
			for await (const row of service.queryStream<{ id: number }>("SELECT * FROM test")) {
				results.push(row);
			}

			expect(results).toEqual([{ id: 1 }, { id: 2 }]);
			expect(mockClient.query).toHaveBeenCalledWith({
				query: "SELECT * FROM test",
				format: "JSONEachRow",
				query_params: undefined,
			});
		});

		it("должен обрабатывать данные разбитые на чанки", async () => {
			const mockStream = {
				stream: jest.fn().mockReturnValue(
					(async function* () {
						yield Buffer.from('{"id":1}\n{"id":');
						yield Buffer.from('2}\n{"id":3}\n');
					})()
				),
			};
			mockClient.query.mockResolvedValue(mockStream);

			const results: Array<{ id: number }> = [];
			for await (const row of service.queryStream<{ id: number }>("SELECT * FROM test")) {
				results.push(row);
			}

			expect(results).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
		});

		it("должен обрабатывать некорректные JSON строки", async () => {
			const mockStream = {
				stream: jest.fn().mockReturnValue(
					(async function* () {
						yield Buffer.from('{"id":1}\ninvalid json\n{"id":2}\n');
					})()
				),
			};
			mockClient.query.mockResolvedValue(mockStream);

			const results: Array<{ id: number }> = [];
			for await (const row of service.queryStream<{ id: number }>("SELECT * FROM test")) {
				results.push(row);
			}

			expect(results).toEqual([{ id: 1 }, { id: 2 }]);
		});

		it("должен обрабатывать оставшийся буфер", async () => {
			const mockStream = {
				stream: jest.fn().mockReturnValue(
					(async function* () {
						yield Buffer.from('{"id":1}\n{"id":2}');
					})()
				),
			};
			mockClient.query.mockResolvedValue(mockStream);

			const results: Array<{ id: number }> = [];
			for await (const row of service.queryStream<{ id: number }>("SELECT * FROM test")) {
				results.push(row);
			}

			expect(results).toEqual([{ id: 1 }, { id: 2 }]);
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			const iterator = service.queryStream("SELECT * FROM test");
			await expect(iterator[Symbol.asyncIterator]().next()).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("insertBatch", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.insert.mockResolvedValue(undefined);
		});

		it("должен вставлять данные батчами", async () => {
			const rows = Array.from({ length: 25000 }, (_, i) => ({
				id: i,
				name: `test${i}`,
			}));

			await service.insertBatch("test_table", rows, 10000);

			expect(mockClient.insert).toHaveBeenCalledTimes(3);
			expect(mockClient.insert).toHaveBeenNthCalledWith(1, {
				table: "test_table",
				format: "JSONEachRow",
				values: rows.slice(0, 10000),
			});
			expect(mockClient.insert).toHaveBeenNthCalledWith(2, {
				table: "test_table",
				format: "JSONEachRow",
				values: rows.slice(10000, 20000),
			});
			expect(mockClient.insert).toHaveBeenNthCalledWith(3, {
				table: "test_table",
				format: "JSONEachRow",
				values: rows.slice(20000, 25000),
			});
		});

		it("должен фильтровать null и undefined значения", async () => {
			const rows = [{ id: 1 }, null, { id: 2 }, undefined, { id: 3 }];

			await service.insertBatch("test_table", rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "test_table",
				format: "JSONEachRow",
				values: [{ id: 1 }, { id: 2 }, { id: 3 }],
			});
		});

		it("должен использовать кастомный формат", async () => {
			const rows = [{ id: 1 }, { id: 2 }];

			await service.insertBatch("test_table", rows, 10000, "JSON");

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "test_table",
				format: "JSON",
				values: rows,
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.insertBatch("test_table", [{ id: 1 }])).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("insertAsync", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.insert.mockResolvedValue(undefined);
		});

		it("должен вставлять данные асинхронно", async () => {
			const rows = [{ id: 1 }, { id: 2 }];

			await service.insertAsync("test_table", rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "test_table",
				format: "JSONEachRow",
				values: rows,
				clickhouse_settings: {
					async_insert: 1,
					wait_for_async_insert: 0,
				},
			});
		});

		it("должен использовать waitForAsyncInsert = true", async () => {
			const rows = [{ id: 1 }];

			await service.insertAsync("test_table", rows, true);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "test_table",
				format: "JSONEachRow",
				values: rows,
				clickhouse_settings: {
					async_insert: 1,
					wait_for_async_insert: 1,
				},
			});
		});

		it("должен использовать кастомный формат", async () => {
			const rows = [{ id: 1 }];

			await service.insertAsync("test_table", rows, false, "JSON");

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "test_table",
				format: "JSON",
				values: rows,
				clickhouse_settings: {
					async_insert: 1,
					wait_for_async_insert: 0,
				},
			});
		});

		it("должен фильтровать null и undefined значения", async () => {
			const rows = [{ id: 1 }, null, { id: 2 }, undefined];

			await service.insertAsync("test_table", rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "test_table",
				format: "JSONEachRow",
				values: [{ id: 1 }, { id: 2 }],
				clickhouse_settings: {
					async_insert: 1,
					wait_for_async_insert: 0,
				},
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.insertAsync("test_table", [{ id: 1 }])).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("dropPartition", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен удалять партицию", async () => {
			await service.dropPartition("test_table", "2023-01-01");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE test_table DROP PARTITION '2023-01-01'",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.dropPartition("test_table", "2023-01-01")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("attachPartition", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен присоединять партицию", async () => {
			await service.attachPartition("test_table", "2023-01-01");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE test_table ATTACH PARTITION '2023-01-01'",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.attachPartition("test_table", "2023-01-01")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("detachPartition", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен отсоединять партицию", async () => {
			await service.detachPartition("test_table", "2023-01-01");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE test_table DETACH PARTITION '2023-01-01'",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.detachPartition("test_table", "2023-01-01")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("optimizeTable", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен оптимизировать таблицу", async () => {
			await service.optimizeTable("test_table");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "OPTIMIZE TABLE test_table",
			});
		});

		it("должен оптимизировать таблицу с FINAL", async () => {
			await service.optimizeTable("test_table", true);

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "OPTIMIZE TABLE test_table FINAL",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.optimizeTable("test_table")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("getTables", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен возвращать список таблиц", async () => {
			const mockData = [{ name: "table1" }, { name: "table2" }];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const tables = await service.getTables();

			expect(tables).toEqual(["table1", "table2"]);
			expect(mockClient.query).toHaveBeenCalled();
		});

		it("должен использовать указанную базу данных", async () => {
			const mockData = [{ name: "table1" }];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			await service.getTables("custom_db");

			expect(mockClient.query).toHaveBeenCalledWith(
				expect.objectContaining({
					query_params: { database: "custom_db" },
				})
			);
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.getTables()).rejects.toThrow("Clickhouse client is not initialized");
		});
	});

	describe("getTableSchema", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен возвращать схему таблицы", async () => {
			const mockData = [
				{
					name: "id",
					type: "Int32",
					default_kind: "",
					default_expression: "",
					comment: "",
					codec_expression: "",
					ttl_expression: "",
				},
			];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const schema = await service.getTableSchema("test_table");

			expect(schema).toEqual(mockData);
			expect(mockClient.query).toHaveBeenCalled();
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.getTableSchema("test_table")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("Статическое состояние клиента", () => {
		it("должен поделиться клиентом между экземплярами сервиса", () => {
			const service1 = createService(testConfig, mockLoggerService);
			const service2 = createService(testConfig, mockLoggerService);

			service1.onModuleInit();

			expect(service1.client).toBe(service2.client);
			expect(service1.client).toBe(mockClient);
		});

		it("должен сохранять клиента между пересозданием сервисов", () => {
			service.onModuleInit();
			const originalClient = service.client;

			// Создаем новый сервис
			const newService = createService(testConfig, mockLoggerService);

			expect(newService.client).toBe(originalClient);
			expect(mockedCreateClient).toHaveBeenCalledTimes(1);
		});
	});

	describe("getPartitions", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен возвращать список партиций", async () => {
			const mockData = [{ partition: "2023-01-01" }, { partition: "2023-01-02" }];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const partitions = await service.getPartitions("test_table");

			expect(partitions).toEqual(["2023-01-01", "2023-01-02"]);
		});

		it("должен фильтровать пустые партиции", async () => {
			const mockData = [{ partition: "2023-01-01" }, { partition: "" }, { partition: "2023-01-02" }];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const partitions = await service.getPartitions("test_table");

			expect(partitions).toEqual(["2023-01-01", "2023-01-02"]);
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.getPartitions("test_table")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("update", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен обновлять данные в таблице", async () => {
			await service.update("test_table", "id = 1", { name: "test" });

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE test_table UPDATE name = 'test' WHERE id = 1",
			});
		});

		it("должен обрабатывать несколько полей", async () => {
			await service.update("test_table", "id = 1", {
				name: "test",
				age: 25,
			});

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("ALTER TABLE test_table UPDATE"),
			});
			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("name = 'test'"),
			});
			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("age = 25"),
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.update("test_table", "id = 1", { name: "test" })).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("delete", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен удалять данные из таблицы", async () => {
			await service.delete("test_table", "id = 1");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE test_table DELETE WHERE id = 1",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.delete("test_table", "id = 1")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("createMaterializedView", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать Materialized View", async () => {
			await service.createMaterializedView("test_view", "SELECT * FROM test", "MergeTree");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query:
					"CREATE MATERIALIZED VIEW IF NOT EXISTS test_view ENGINE = MergeTree AS SELECT * FROM test",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(
				service.createMaterializedView("test_view", "SELECT * FROM test", "MergeTree")
			).rejects.toThrow("Clickhouse client is not initialized");
		});
	});

	describe("dropMaterializedView", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен удалять Materialized View", async () => {
			await service.dropMaterializedView("test_view");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "DROP VIEW IF EXISTS test_view",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.dropMaterializedView("test_view")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("createDistributedTable", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать Distributed таблицу без sharding key", async () => {
			await service.createDistributedTable("distributed_table", "cluster", "local_table");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query:
					"CREATE TABLE IF NOT EXISTS distributed_table AS local_table ENGINE = Distributed(cluster, test_db, local_table)",
			});
		});

		it("должен создавать Distributed таблицу с sharding key", async () => {
			await service.createDistributedTable("distributed_table", "cluster", "local_table", "id");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query:
					"CREATE TABLE IF NOT EXISTS distributed_table AS local_table ENGINE = Distributed(cluster, test_db, local_table, sharding_key = id)",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(
				service.createDistributedTable("distributed_table", "cluster", "local_table")
			).rejects.toThrow("Clickhouse client is not initialized");
		});
	});

	describe("createReplicatedTable", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать реплицированную таблицу", async () => {
			await service.createReplicatedTable(
				"replicated_table",
				"/zookeeper/path",
				"id Int32, name String",
				"MergeTree() ORDER BY id"
			);

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("CREATE TABLE IF NOT EXISTS replicated_table"),
			});
			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("ReplicatedMergeTree"),
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(
				service.createReplicatedTable("replicated_table", "/zookeeper/path", "id Int32", "MergeTree()")
			).rejects.toThrow("Clickhouse client is not initialized");
		});
	});

	describe("createTempTable", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать временную таблицу", async () => {
			await service.createTempTable("temp_table", "id Int32, name String");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE TEMPORARY TABLE IF NOT EXISTS temp_table (id Int32, name String)",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.createTempTable("temp_table", "id Int32")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("createDictionary", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать словарь", async () => {
			await service.createDictionary("test_dict", {
				source: { type: "FILE", path: "/path/to/file" },
				layout: { type: "FLAT" },
				structure: {
					key: { name: "id", type: "Int32" },
					attributes: [{ name: "name", type: "String" }],
				},
			});

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("CREATE DICTIONARY IF NOT EXISTS test_dict"),
			});
		});

		it("должен создавать словарь с lifetime", async () => {
			await service.createDictionary("test_dict", {
				source: { type: "FILE", path: "/path/to/file" },
				layout: { type: "FLAT" },
				lifetime: { min: 300, max: 600 },
				structure: {
					key: { name: "id", type: "Int32" },
					attributes: [{ name: "name", type: "String" }],
				},
			});

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("LIFETIME(MIN 300 MAX 600)"),
			});
		});

		it("должен создавать словарь с default_value", async () => {
			await service.createDictionary("test_dict", {
				source: { type: "FILE", path: "/path/to/file" },
				layout: { type: "FLAT" },
				structure: {
					key: { name: "id", type: "Int32" },
					attributes: [
						{
							name: "name",
							type: "String",
							default_value: "unknown",
						},
					],
				},
			});

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("DEFAULT unknown"),
			});
		});

		it("должен создавать словарь с дополнительными параметрами layout", async () => {
			await service.createDictionary("test_dict", {
				source: { type: "FILE", path: "/path/to/file" },
				layout: { type: "HASHED", size_in_cells: 1000 },
				structure: {
					key: { name: "id", type: "Int32" },
					attributes: [{ name: "name", type: "String" }],
				},
			});

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("LAYOUT(HASHED"),
			});
			expect(mockClient.exec).toHaveBeenCalledWith({
				query: expect.stringContaining("size_in_cells"),
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(
				service.createDictionary("test_dict", {
					source: { type: "FILE" },
					layout: { type: "FLAT" },
					structure: {
						key: { name: "id", type: "Int32" },
						attributes: [],
					},
				})
			).rejects.toThrow("Clickhouse client is not initialized");
		});
	});

	describe("reloadDictionary", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен перезагружать словарь", async () => {
			await service.reloadDictionary("test_dict");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "SYSTEM RELOAD DICTIONARY test_dict",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.reloadDictionary("test_dict")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("createFunction", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать пользовательскую функцию", async () => {
			await service.createFunction("test_func", "x + 1");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE FUNCTION IF NOT EXISTS test_func AS x + 1",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.createFunction("test_func", "x + 1")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("createMacro", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать макрос", async () => {
			await service.createMacro("test_macro", "value");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE MACRO IF NOT EXISTS test_macro AS value",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.createMacro("test_macro", "value")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("getQuotaUsage", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен возвращать информацию о квотах", async () => {
			const mockData = [
				{
					quota_name: "default",
					quota_key: "user",
					duration: 3600,
					max: 1000,
					used: 100,
					quota_interval: 3600,
				},
			];
			const mockResult = {
				json: jest.fn().mockResolvedValue({ data: mockData }),
			};
			mockClient.query.mockResolvedValue(mockResult);

			const quotas = await service.getQuotaUsage();

			expect(quotas).toEqual(mockData);
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.getQuotaUsage()).rejects.toThrow("Clickhouse client is not initialized");
		});
	});

	describe("backupTable", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен создавать бэкап таблицы", async () => {
			await service.backupTable("test_table", "backup_path");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "BACKUP TABLE test_table TO Disk('backups', 'backup_path')",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.backupTable("test_table", "backup_path")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("restoreTable", () => {
		beforeEach(() => {
			service.onModuleInit();
			mockClient.exec.mockResolvedValue(undefined);
		});

		it("должен восстанавливать таблицу из бэкапа", async () => {
			await service.restoreTable("test_table", "backup_path");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "RESTORE TABLE test_table FROM Disk('backups', 'backup_path')",
			});
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.restoreTable("test_table", "backup_path")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("validateQuery", () => {
		beforeEach(() => {
			service.onModuleInit();
		});

		it("должен возвращать true для валидного запроса", async () => {
			mockClient.exec.mockResolvedValue(undefined);

			const result = await service.validateQuery("SELECT 1");

			expect(result).toBe(true);
			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "EXPLAIN SYNTAX SELECT 1",
			});
		});

		it("должен возвращать false для невалидного запроса", async () => {
			mockClient.exec.mockRejectedValue(new Error("Syntax error"));

			const result = await service.validateQuery("INVALID SQL");

			expect(result).toBe(false);
		});

		it("должен выбрасывать ошибку если клиент не инициализирован", async () => {
			ClickhouseConnectionService.client = undefined;

			await expect(service.validateQuery("SELECT 1")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("migrate", () => {
		beforeEach(() => {
			service.onModuleInit();
			jest.spyOn(fs, "existsSync").mockReturnValue(true);
			jest
				.spyOn(fs, "readdirSync")
				.mockReturnValue(["1_create_table.sql"] as unknown as ReturnType<typeof fs.readdirSync>);
			jest.spyOn(fs, "readFileSync").mockReturnValue("CREATE TABLE test (id Int32)");
			mockClient.ping.mockResolvedValue(undefined);
			mockClient.exec.mockResolvedValue(undefined);
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue([]),
			});
			mockClient.insert.mockResolvedValue(undefined);
		});

		it("должен вызывать clickhouse-migrations с host, user, password, db из конфига", async () => {
			await service.migrate("/migrations");

			expect(mockClient.ping).toHaveBeenCalled();
			expect(mockClient.exec).toHaveBeenCalled();
		});

		it("должен применять миграции из migrationsPath конфига", async () => {
			service = createService(
				{ ...testConfig, migrationsPath: "/abs/path/migrations" },
				mockLoggerService
			);
			service.onModuleInit();

			await service.migrate();
			expect(mockClient.exec).toHaveBeenCalled();
		});

		it("должен выбрасывать ошибку если путь не передан и не задан в конфиге", async () => {
			await expect(service.migrate()).rejects.toThrow("Migrations path is required");
		});

		it("должен использовать явно переданный путь вместо config migrationsPath", async () => {
			service = createService({ ...testConfig, migrationsPath: "/config/path" }, mockLoggerService);
			service.onModuleInit();

			await service.migrate("/override/path");
			expect(fs.readdirSync).toHaveBeenCalledWith("/override/path");
		});
	});

	describe("migrateStatus", () => {
		beforeEach(() => {
			service.onModuleInit();
			jest.spyOn(fs, "existsSync").mockReturnValue(true);
			jest
				.spyOn(fs, "readdirSync")
				.mockReturnValue(["1_create_table.sql"] as unknown as ReturnType<typeof fs.readdirSync>);
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue([{ migration_name: "1_create_table.sql" }]),
			});
		});

		it("должен возвращать статус миграций при явной передаче пути", async () => {
			const status = await service.migrateStatus("/migrations");

			expect(status.applied).toEqual(["1_create_table.sql"]);
			expect(status.pending).toEqual([]);
		});

		it("должен возвращать статус миграций из migrationsPath конфига", async () => {
			service = createService(
				{ ...testConfig, migrationsPath: "/abs/path/migrations" },
				mockLoggerService
			);
			service.onModuleInit();

			const status = await service.migrateStatus();
			expect(status.applied).toEqual(["1_create_table.sql"]);
		});

		it("должен выбрасывать ошибку если путь не передан и не задан в конфиге", async () => {
			await expect(service.migrateStatus()).rejects.toThrow("Migrations path is required");
		});
	});
});
