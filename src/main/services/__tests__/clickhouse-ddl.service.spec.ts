import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseDdlService from "src/main/services/clickhouse-ddl.service";

import type { ClickHouseClient } from "@clickhouse/client";
import type { LoggerService } from "@makebelieve21213-packages/logger";
import type { ClickhouseConfig } from "src/types/clickhouse.config";
import type { DictionaryConfig } from "src/types/dictionary-config";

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

describe("ClickhouseDdlService", () => {
	let service: ClickhouseDdlService;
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
		service = new ClickhouseDdlService(connectionService);
		jest.clearAllMocks();
	});

	afterEach(() => {
		ClickhouseConnectionService.client = undefined;
	});

	const withClient = () => {
		ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
		mockClient.exec.mockResolvedValue(undefined);
	};

	describe("createMaterializedView", () => {
		it("должен создавать материализованное представление", async () => {
			withClient();
			await service.createMaterializedView("mv_test", "SELECT 1", "Memory");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE MATERIALIZED VIEW IF NOT EXISTS mv_test ENGINE = Memory AS SELECT 1",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.createMaterializedView("mv", "SELECT 1", "Memory")).rejects.toThrow(
				ClickhouseError
			);
		});
	});

	describe("dropMaterializedView", () => {
		it("должен удалять представление", async () => {
			withClient();
			await service.dropMaterializedView("mv_test");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "DROP VIEW IF EXISTS mv_test",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.dropMaterializedView("mv")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("createDistributedTable", () => {
		it("должен создавать распределённую таблицу без sharding_key", async () => {
			withClient();
			await service.createDistributedTable("dist_table", "cluster", "local_table");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query:
					"CREATE TABLE IF NOT EXISTS dist_table AS local_table ENGINE = Distributed(cluster, test_db, local_table)",
			});
		});

		it("должен создавать распределённую таблицу с sharding_key", async () => {
			withClient();
			await service.createDistributedTable("dist_table", "cluster", "local_table", "cityHash64(id)");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query:
					"CREATE TABLE IF NOT EXISTS dist_table AS local_table ENGINE = Distributed(cluster, test_db, local_table, sharding_key = cityHash64(id))",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.createDistributedTable("t", "c", "l")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("createReplicatedTable", () => {
		it("должен создавать реплицированную таблицу", async () => {
			withClient();
			await service.createReplicatedTable(
				"rep_table",
				"/clickhouse/tables/1",
				"id Int32, name String",
				"MergeTree"
			);

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: `CREATE TABLE IF NOT EXISTS rep_table (id Int32, name String) ENGINE = ReplicatedMergeTree('/clickhouse/tables/1', '{replica}')`,
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(
				service.createReplicatedTable("t", "/path", "id Int32", "MergeTree")
			).rejects.toThrow(ClickhouseError);
		});
	});

	describe("createTempTable", () => {
		it("должен создавать временную таблицу", async () => {
			withClient();
			await service.createTempTable("temp_t", "id Int32, name String");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE TEMPORARY TABLE IF NOT EXISTS temp_t (id Int32, name String)",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.createTempTable("t", "id Int32")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("createDictionary", () => {
		const baseDictConfig: DictionaryConfig = {
			source: { type: "FILE", path: "/data.csv", format: "CSV" },
			layout: { type: "flat" },
			structure: {
				key: { name: "id", type: "UInt64" },
				attributes: [
					{ name: "name", type: "String" },
					{ name: "value", type: "Int32", default_value: 0 },
				],
			},
		};

		it("должен создавать словарь без lifetime", async () => {
			withClient();
			await service.createDictionary("dict1", baseDictConfig);

			expect(mockClient.exec).toHaveBeenCalled();
			const call = (mockClient.exec as jest.Mock).mock.calls[0][0];
			expect(call.query).toContain("CREATE DICTIONARY IF NOT EXISTS dict1");
			expect(call.query).toContain("id UInt64");
			expect(call.query).toContain("name String");
			expect(call.query).toContain("value Int32 DEFAULT 0");
		});

		it("должен создавать словарь с lifetime", async () => {
			withClient();
			await service.createDictionary("dict2", {
				...baseDictConfig,
				lifetime: { min: 60, max: 300 },
			});

			const call = (mockClient.exec as jest.Mock).mock.calls[0][0];
			expect(call.query).toContain("LIFETIME(MIN 60 MAX 300)");
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.createDictionary("d", baseDictConfig)).rejects.toThrow(ClickhouseError);
		});
	});

	describe("reloadDictionary", () => {
		it("должен перезагружать словарь", async () => {
			withClient();
			await service.reloadDictionary("dict1");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "SYSTEM RELOAD DICTIONARY dict1",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.reloadDictionary("dict")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("createFunction", () => {
		it("должен создавать функцию", async () => {
			withClient();
			await service.createFunction("my_func", "x + 1");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE FUNCTION IF NOT EXISTS my_func AS x + 1",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.createFunction("f", "1")).rejects.toThrow(ClickhouseError);
		});
	});

	describe("createMacro", () => {
		it("должен создавать макрос", async () => {
			withClient();
			await service.createMacro("macro1", "'value'");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "CREATE MACRO IF NOT EXISTS macro1 AS 'value'",
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.createMacro("m", "v")).rejects.toThrow(ClickhouseError);
		});
	});
});
