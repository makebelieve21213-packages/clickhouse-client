import { createClient } from "@clickhouse/client";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";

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

describe("ClickhouseConnectionService", () => {
	let service: ClickhouseConnectionService;
	let mockLoggerService: jest.Mocked<LoggerService>;
	let mockProcessOn: jest.SpyInstance;
	let mockProcessExit: jest.SpyInstance;

	const testConfig: ClickhouseConfig = {
		url: "http://localhost:8123",
		username: "test_user",
		password: "test_password",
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
		mockProcessOn = jest.spyOn(process, "on").mockImplementation(() => process);
		mockProcessExit = jest.spyOn(process, "exit").mockImplementation(() => {
			throw new Error("process.exit called");
		});
		jest.clearAllMocks();
		(createClient as jest.Mock).mockReturnValue(mockClient as unknown as ClickHouseClient);
	});

	afterEach(() => {
		mockProcessOn.mockRestore();
		mockProcessExit.mockRestore();
		ClickhouseConnectionService.client = undefined;
	});

	describe("constructor", () => {
		it("должен вызывать setContext с именем сервиса", () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			expect(mockLoggerService.setContext).toHaveBeenCalledWith("ClickhouseConnectionService");
		});
	});

	describe("clickhouseConfig", () => {
		it("должен возвращать переданную конфигурацию", () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			expect(service.clickhouseConfig).toEqual(testConfig);
		});
	});

	describe("client", () => {
		it("должен возвращать undefined когда клиент не инициализирован", () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			expect(service.client).toBeUndefined();
		});

		it("должен возвращать клиента после onModuleInit", () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			service.onModuleInit();
			expect(service.client).toBe(mockClient);
		});
	});

	describe("onModuleInit", () => {
		it("должен создавать клиента с базовой конфигурацией", () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			service.onModuleInit();

			expect(createClient).toHaveBeenCalledWith({
				url: testConfig.url,
				username: testConfig.username,
				password: testConfig.password,
				database: testConfig.database,
			});
			expect(mockLoggerService.log).toHaveBeenCalledWith("Starting Clickhouse client");
			expect(mockProcessOn).toHaveBeenCalledWith("SIGINT", expect.any(Function));
			expect(mockProcessOn).toHaveBeenCalledWith("SIGTERM", expect.any(Function));
		});

		it("должен добавлять опциональные поля конфигурации", () => {
			const fullConfig: ClickhouseConfig = {
				...testConfig,
				request_timeout: 5000,
				compression: { request: true, response: true },
				max_open_connections: 10,
				application: "test-app",
				session_timeout: 60,
				keep_alive: true,
				settings: { max_threads: 4 },
			};
			service = new ClickhouseConnectionService(fullConfig, mockLoggerService);
			service.onModuleInit();

			expect(createClient).toHaveBeenCalledWith({
				url: fullConfig.url,
				username: fullConfig.username,
				password: fullConfig.password,
				database: fullConfig.database,
				request_timeout: 5000,
				compression: { request: true, response: true },
				max_open_connections: 10,
				application: "test-app",
				session_timeout: 60,
				keep_alive: true,
				settings: { max_threads: 4 },
			});
		});

		it("должен добавлять keep_alive: false когда явно false", () => {
			service = new ClickhouseConnectionService(
				{ ...testConfig, keep_alive: false },
				mockLoggerService
			);
			service.onModuleInit();
			expect(createClient).toHaveBeenCalledWith(expect.objectContaining({ keep_alive: false }));
		});

		it("не должен создавать клиента если он уже существует", () => {
			ClickhouseConnectionService.client = mockClient as unknown as ClickHouseClient;
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			service.onModuleInit();

			expect(createClient).not.toHaveBeenCalled();
		});
	});

	describe("onModuleDestroy", () => {
		it("должен логировать и вызывать shutdown", async () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			service.onModuleInit();
			mockClient.close.mockResolvedValue(undefined);

			await expect(service.onModuleDestroy()).rejects.toThrow("process.exit called");
			expect(mockLoggerService.log).toHaveBeenCalledWith("Clickhouse client is closed");
			expect(mockClient.close).toHaveBeenCalled();
			expect(mockProcessExit).toHaveBeenCalledWith(0);
		});
	});

	describe("shutdown", () => {
		it("должен закрывать клиента и вызывать process.exit", async () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			service.onModuleInit();
			mockClient.close.mockResolvedValue(undefined);

			await expect(service.shutdown()).rejects.toThrow("process.exit called");
			expect(mockClient.close).toHaveBeenCalled();
			expect(ClickhouseConnectionService.client).toBeUndefined();
		});

		it("должен обрабатывать отсутствие клиента", async () => {
			service = new ClickhouseConnectionService(testConfig, mockLoggerService);
			await expect(service.shutdown()).rejects.toThrow("process.exit called");
			expect(ClickhouseConnectionService.client).toBeUndefined();
		});
	});
});
