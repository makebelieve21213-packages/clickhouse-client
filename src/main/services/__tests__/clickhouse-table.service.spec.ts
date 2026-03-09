import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseQueryService from "src/main/services/clickhouse-query.service";
import ClickhouseTableService from "src/main/services/clickhouse-table.service";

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

describe("ClickhouseTableService", () => {
	let service: ClickhouseTableService;
	let connectionService: ClickhouseConnectionService;
	let queryService: ClickhouseQueryService;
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
		queryService = new ClickhouseQueryService(connectionService);
		service = new ClickhouseTableService(connectionService, queryService);
		jest.clearAllMocks();
		mockClient.exec.mockResolvedValue(undefined);
		mockClient.query.mockResolvedValue({
			json: jest.fn().mockResolvedValue([]),
		});
	});

	afterEach(() => {
		ClickhouseConnectionService.client = undefined;
	});

	const withClient = () => {
		ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
	};

	describe("dropPartition", () => {
		it("должен удалять партицию", async () => {
			withClient();
			await service.dropPartition("table1", "2024-01-01");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE table1 DROP PARTITION '2024-01-01'",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.dropPartition("t", "p")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("attachPartition", () => {
		it("должен присоединять партицию", async () => {
			withClient();
			await service.attachPartition("table1", "2024-01-01");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE table1 ATTACH PARTITION '2024-01-01'",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.attachPartition("t", "p")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("detachPartition", () => {
		it("должен отсоединять партицию", async () => {
			withClient();
			await service.detachPartition("table1", "2024-01-01");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE table1 DETACH PARTITION '2024-01-01'",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.detachPartition("t", "p")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("optimizeTable", () => {
		it("должен оптимизировать таблицу без FINAL по умолчанию", async () => {
			withClient();
			await service.optimizeTable("table1");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "OPTIMIZE TABLE table1",
			});
		});

		it("должен оптимизировать таблицу с FINAL", async () => {
			withClient();
			await service.optimizeTable("table1", true);

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "OPTIMIZE TABLE table1 FINAL",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.optimizeTable("t")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("getTables", () => {
		it("должен возвращать список таблиц из базы по умолчанию", async () => {
			withClient();
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue([{ name: "t1" }, { name: "t2" }]),
			});

			const result = await service.getTables();

			expect(mockClient.query).toHaveBeenCalled();
			expect(result).toEqual(["t1", "t2"]);
		});

		it("должен использовать указанную базу", async () => {
			withClient();
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue([{ name: "t1" }]),
			});

			await service.getTables("other_db");

			expect(mockClient.query).toHaveBeenCalledWith(
				expect.objectContaining({
					query_params: expect.objectContaining({ database: "other_db" }),
				})
			);
		});
	});

	describe("getTableSchema", () => {
		it("должен возвращать схему таблицы", async () => {
			withClient();
			const schema = [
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
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue(schema),
			});

			const result = await service.getTableSchema("table1");

			expect(result).toEqual(schema);
			expect(mockClient.query).toHaveBeenCalledWith(
				expect.objectContaining({
					query_params: expect.objectContaining({
						tableName: "table1",
						database: "test_db",
					}),
				})
			);
		});
	});

	describe("getPartitions", () => {
		it("должен возвращать список партиций", async () => {
			withClient();
			mockClient.query.mockResolvedValue({
				json: jest
					.fn()
					.mockResolvedValue([
						{ partition: "2024-01-01" },
						{ partition: "2024-01-02" },
						{ partition: "" },
					]),
			});

			const result = await service.getPartitions("table1");

			expect(result).toEqual(["2024-01-01", "2024-01-02"]);
		});
	});

	describe("update", () => {
		it("должен обновлять данные в таблице", async () => {
			withClient();
			await service.update("table1", "id = 1", { name: "new", value: 42 });

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE table1 UPDATE name = 'new', value = 42 WHERE id = 1",
			});
		});

		it("должен экранировать строковые значения", async () => {
			withClient();
			await service.update("table1", "id = 1", { name: "test" });

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE table1 UPDATE name = 'test' WHERE id = 1",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.update("t", "1=1", {})).rejects.toThrow(ClickhouseError);
		});
	});

	describe("delete", () => {
		it("должен удалять данные по условию", async () => {
			withClient();
			await service.delete("table1", "id < 10");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "ALTER TABLE table1 DELETE WHERE id < 10",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.delete("t", "1=1")).rejects.toThrow(ClickhouseError);
		});
	});
});
