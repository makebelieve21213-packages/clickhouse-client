import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseQueryService from "src/main/services/clickhouse-query.service";

import type { ClickHouseClient } from "@clickhouse/client";
import type { LoggerService } from "@makebelieve21213-packages/logger";
import type { ClickhouseConfig } from "src/types/clickhouse.config";

const mockClient = {
	exec: jest.fn(),
	query: jest.fn(),
	insert: jest.fn(),
	close: jest.fn(),
};

jest.mock("@clickhouse/client", () => ({
	createClient: jest.fn(() => ({
		exec: jest.fn(),
		query: jest.fn(),
		insert: jest.fn(),
		close: jest.fn(),
	})),
}));

describe("ClickhouseQueryService", () => {
	let service: ClickhouseQueryService;
	let connectionService: ClickhouseConnectionService;
	let mockLoggerService: jest.Mocked<LoggerService>;

	const testConfig: ClickhouseConfig = {
		url: "http://localhost:8123",
		username: "test",
		password: "test",
		database: "test_db",
	};

	beforeEach(() => {
		ClickhouseConnectionService.client = undefined;
		mockLoggerService = {
			setContext: jest.fn(),
			log: jest.fn(),
			info: jest.fn(),
			warn: jest.fn(),
			error: jest.fn(),
		} as unknown as jest.Mocked<LoggerService>;
		connectionService = new ClickhouseConnectionService(testConfig, mockLoggerService);
		service = new ClickhouseQueryService(connectionService);
		jest.clearAllMocks();
	});

	afterEach(() => {
		ClickhouseConnectionService.client = undefined;
	});

	const withClient = () => {
		ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
	};

	describe("healthCheck", () => {
		it("должен возвращать false когда клиент не инициализирован", async () => {
			const result = await service.healthCheck();
			expect(result).toBe(false);
		});

		it("должен возвращать true при успешном запросе", async () => {
			withClient();
			mockClient.query.mockResolvedValue({ json: jest.fn().mockResolvedValue({}) });

			const result = await service.healthCheck();

			expect(result).toBe(true);
			expect(mockClient.query).toHaveBeenCalledWith({
				query: "SELECT 1",
				format: "JSON",
			});
		});

		it("должен возвращать false при ошибке запроса", async () => {
			withClient();
			mockClient.query.mockRejectedValue(new Error("Connection failed"));

			const result = await service.healthCheck();

			expect(result).toBe(false);
		});
	});

	describe("exec", () => {
		it("должен выполнять один запрос", async () => {
			withClient();
			mockClient.exec.mockResolvedValue(undefined);

			await service.exec("CREATE TABLE t (id Int32)");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE TABLE t (id Int32)",
				query_params: undefined,
				clickhouse_settings: undefined,
			});
		});

		it("должен разбивать по точке с запятой и выполнять несколько запросов", async () => {
			withClient();
			mockClient.exec.mockResolvedValue(undefined);

			await service.exec("CREATE TABLE t1 (id Int32); INSERT INTO t1 VALUES (1);");

			expect(mockClient.exec).toHaveBeenCalledTimes(2);
			expect(mockClient.exec).toHaveBeenNthCalledWith(1, {
				query: "CREATE TABLE t1 (id Int32)",
				query_params: undefined,
				clickhouse_settings: undefined,
			});
			expect(mockClient.exec).toHaveBeenNthCalledWith(2, {
				query: "INSERT INTO t1 VALUES (1)",
				query_params: undefined,
				clickhouse_settings: undefined,
			});
		});

		it("должен передавать params и settings", async () => {
			withClient();
			mockClient.exec.mockResolvedValue(undefined);
			const params = { id: 1 };
			const settings = { max_threads: 4 };

			await service.exec("SELECT {id:Int32}", params, settings);

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "SELECT {id:Int32}",
				query_params: params,
				clickhouse_settings: settings,
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.exec("SELECT 1")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("query", () => {
		it("должен возвращать данные в формате JSON (массив)", async () => {
			withClient();
			const data = [{ id: 1 }, { id: 2 }];
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue(data),
			});

			const result = await service.query<{ id: number }>("SELECT * FROM t");

			expect(result).toEqual(data);
			expect(mockClient.query).toHaveBeenCalledWith({
				query: "SELECT * FROM t",
				format: "JSON",
				query_params: undefined,
				clickhouse_settings: undefined,
			});
		});

		it("должен возвращать данные в формате JSON (объект с data)", async () => {
			withClient();
			const data = [{ id: 1 }];
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue({ data }),
			});

			const result = await service.query<{ id: number }>("SELECT * FROM t");

			expect(result).toEqual(data);
		});

		it("должен возвращать пустой массив при отсутствии data", async () => {
			withClient();
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue({}),
			});

			const result = await service.query("SELECT * FROM t");

			expect(result).toEqual([]);
		});

		it("должен возвращать пустой массив при null/undefined result", async () => {
			withClient();
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue(null),
			});

			const result = await service.query("SELECT * FROM t");

			expect(result).toEqual([]);
		});

		it("должен парсить JSONEachRow формат", async () => {
			withClient();
			mockClient.query.mockResolvedValue({
				text: jest.fn().mockResolvedValue('{"id":1}\n{"id":2}\n'),
			});

			const result = await service.query<{ id: number }>("SELECT * FROM t", undefined, "JSONEachRow");

			expect(result).toEqual([{ id: 1 }, { id: 2 }]);
			expect(mockClient.query).toHaveBeenCalledWith(
				expect.objectContaining({ format: "JSONEachRow" })
			);
		});

		it("должен выбрасывать ошибку для формата CSV в query", async () => {
			withClient();
			mockClient.query.mockResolvedValue({ text: jest.fn().mockResolvedValue("") });

			await expect(service.query("SELECT * FROM t", undefined, "CSV")).rejects.toThrow(
				ClickhouseError
			);
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.query("SELECT 1")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("queryStream", () => {
		it("должен стримить результаты", async () => {
			withClient();
			const chunks = ['{"id":1}\n', '{"id":2}\n'];
			const asyncIter = (async function* () {
				for (const c of chunks) {
					yield Buffer.from(c);
				}
			})();
			mockClient.query.mockResolvedValue({
				stream: jest.fn().mockReturnValue(asyncIter),
			});

			const results: unknown[] = [];
			for await (const row of service.queryStream<{ id: number }>("SELECT * FROM t")) {
				results.push(row);
			}

			expect(results).toEqual([{ id: 1 }, { id: 2 }]);
		});

		it("должен обрабатывать неполные строки в буфере", async () => {
			withClient();
			const chunks = ['{"id":1}\n{"', 'id":2}\n'];
			const asyncIter = (async function* () {
				for (const c of chunks) {
					yield Buffer.from(c);
				}
			})();
			mockClient.query.mockResolvedValue({
				stream: jest.fn().mockReturnValue(asyncIter),
			});

			const results: unknown[] = [];
			for await (const row of service.queryStream<{ id: number }>("SELECT * FROM t")) {
				results.push(row);
			}

			expect(results).toEqual([{ id: 1 }, { id: 2 }]);
		});

		it("должен игнорировать некорректные JSON строки", async () => {
			withClient();
			const chunks = ['{"id":1}\n', "invalid\n", '{"id":2}\n'];
			const asyncIter = (async function* () {
				for (const c of chunks) {
					yield Buffer.from(c);
				}
			})();
			mockClient.query.mockResolvedValue({
				stream: jest.fn().mockReturnValue(asyncIter),
			});

			const results: unknown[] = [];
			for await (const row of service.queryStream<{ id: number }>("SELECT * FROM t")) {
				results.push(row);
			}

			expect(results).toEqual([{ id: 1 }, { id: 2 }]);
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(
				(async () => {
					for await (const _ of service.queryStream("SELECT 1")) {
						// consume
					}
				})()
			).rejects.toThrow(ClickhouseError);
		});
	});
});
