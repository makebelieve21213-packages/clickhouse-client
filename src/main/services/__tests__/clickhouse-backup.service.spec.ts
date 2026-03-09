import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseBackupService from "src/main/services/clickhouse-backup.service";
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

describe("ClickhouseBackupService", () => {
	let service: ClickhouseBackupService;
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
		service = new ClickhouseBackupService(connectionService, queryService);
		jest.clearAllMocks();
	});

	afterEach(() => {
		ClickhouseConnectionService.client = undefined;
	});

	describe("getQuotaUsage", () => {
		it("должен возвращать данные квот через queryService", async () => {
			ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
			const quotaData = [
				{
					quota_name: "default",
					quota_key: "default",
					duration: 0,
					max: 0,
					used: 0,
					quota_interval: 0,
				},
			];
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue(quotaData),
			});

			// queryService.query использует client.query
			mockClient.query.mockResolvedValue({
				json: jest.fn().mockResolvedValue(quotaData),
			});

			const result = await service.getQuotaUsage();

			expect(mockClient.query).toHaveBeenCalled();
			expect(result).toEqual(quotaData);
		});

		it("должен выбрасывать ошибку когда клиент не инициализирован", async () => {
			await expect(service.getQuotaUsage()).rejects.toThrow(ClickhouseError);
		});
	});

	describe("backupTable", () => {
		it("должен выполнять BACKUP TABLE", async () => {
			ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
			mockClient.exec.mockResolvedValue(undefined);

			await service.backupTable("my_table", "backup/path");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "BACKUP TABLE my_table TO Disk('backups', 'backup/path')",
			});
		});

		it("должен выбрасывать ошибку когда клиент не инициализирован", async () => {
			await expect(service.backupTable("table", "path")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("restoreTable", () => {
		it("должен выполнять RESTORE TABLE", async () => {
			ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
			mockClient.exec.mockResolvedValue(undefined);

			await service.restoreTable("my_table", "backup/path");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "RESTORE TABLE my_table FROM Disk('backups', 'backup/path')",
			});
		});

		it("должен выбрасывать ошибку когда клиент не инициализирован", async () => {
			await expect(service.restoreTable("table", "path")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});

	describe("validateQuery", () => {
		it("должен возвращать true при валидном запросе", async () => {
			ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
			mockClient.exec.mockResolvedValue(undefined);

			const result = await service.validateQuery("SELECT 1");

			expect(mockClient.exec).toHaveBeenCalledWith({
				query: "EXPLAIN SYNTAX SELECT 1",
			});
			expect(result).toBe(true);
		});

		it("должен возвращать false при невалидном запросе", async () => {
			ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
			mockClient.exec.mockRejectedValue(new Error("Syntax error"));

			const result = await service.validateQuery("INVALID SQL");

			expect(result).toBe(false);
		});

		it("должен выбрасывать ошибку когда клиент не инициализирован", async () => {
			await expect(service.validateQuery("SELECT 1")).rejects.toThrow(
				"Clickhouse client is not initialized"
			);
		});
	});
});
