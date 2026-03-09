import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseInsertService from "src/main/services/clickhouse-insert.service";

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

describe("ClickhouseInsertService", () => {
	let service: ClickhouseInsertService;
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
		service = new ClickhouseInsertService(connectionService);
		jest.clearAllMocks();
		mockClient.insert.mockResolvedValue(undefined);
	});

	afterEach(() => {
		ClickhouseConnectionService.client = undefined;
	});

	const withClient = () => {
		ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
	};

	describe("insert", () => {
		it("должен вставлять данные в формате JSONEachRow по умолчанию", async () => {
			withClient();
			const rows = [{ id: 1, name: "a" }];

			await service.insert("table1", rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "table1",
				format: "JSONEachRow",
				values: rows,
			});
		});

		it("должен вставлять данные в формате JSON", async () => {
			withClient();
			const rows = [{ id: 1 }];

			await service.insert("table1", rows, "JSON");

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "table1",
				format: "JSON",
				values: rows,
			});
		});

		it("должен вставлять данные в формате CSV", async () => {
			withClient();
			const rows = [{ id: 1 }];

			await service.insert("table1", rows, "CSV");

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "table1",
				format: "CSV",
				values: rows,
			});
		});

		it("должен фильтровать null и undefined из строк", async () => {
			withClient();
			const rows = [{ id: 1 }, null, { id: 2 }, undefined, { id: 3 }];

			await service.insert("table1", rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "table1",
				format: "JSONEachRow",
				values: [{ id: 1 }, { id: 2 }, { id: 3 }],
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.insert("t", [])).rejects.toThrow("Clickhouse client is not initialized");
		});
	});

	describe("insertBatch", () => {
		it("должен вставлять данные батчами по умолчанию 10000", async () => {
			withClient();
			const rows = Array.from({ length: 25 }, (_, i) => ({ id: i }));

			await service.insertBatch("table1", rows, 10);

			expect(mockClient.insert).toHaveBeenCalledTimes(3);
			expect(mockClient.insert).toHaveBeenNthCalledWith(1, {
				table: "table1",
				format: "JSONEachRow",
				values: rows.slice(0, 10),
			});
			expect(mockClient.insert).toHaveBeenNthCalledWith(2, {
				table: "table1",
				format: "JSONEachRow",
				values: rows.slice(10, 20),
			});
			expect(mockClient.insert).toHaveBeenNthCalledWith(3, {
				table: "table1",
				format: "JSONEachRow",
				values: rows.slice(20, 25),
			});
		});

		it("должен фильтровать null и undefined", async () => {
			withClient();
			const rows = [null, { id: 1 }, undefined, { id: 2 }];

			await service.insertBatch("table1", rows, 10);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "table1",
				format: "JSONEachRow",
				values: [{ id: 1 }, { id: 2 }],
			});
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.insertBatch("t", [])).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("insertAsync", () => {
		it("должен вставлять с async_insert и wait_for_async_insert: false по умолчанию", async () => {
			withClient();
			const rows = [{ id: 1 }];

			await service.insertAsync("table1", rows);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "table1",
				format: "JSONEachRow",
				values: rows,
				clickhouse_settings: {
					async_insert: 1,
					wait_for_async_insert: 0,
				},
			});
		});

		it("должен вставлять с wait_for_async_insert: 1 когда true", async () => {
			withClient();
			const rows = [{ id: 1 }];

			await service.insertAsync("table1", rows, true);

			expect(mockClient.insert).toHaveBeenCalledWith({
				table: "table1",
				format: "JSONEachRow",
				values: rows,
				clickhouse_settings: {
					async_insert: 1,
					wait_for_async_insert: 1,
				},
			});
		});

		it("должен фильтровать null и undefined", async () => {
			withClient();
			const rows = [null, { id: 1 }];

			await service.insertAsync("table1", rows);

			expect(mockClient.insert).toHaveBeenCalledWith(
				expect.objectContaining({
					values: [{ id: 1 }],
				})
			);
		});

		it("должен выбрасывать ошибку без клиента", async () => {
			await expect(service.insertAsync("t", [])).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});
});
