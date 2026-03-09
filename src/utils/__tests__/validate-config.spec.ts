import ClickhouseConfigError from "src/errors/clickhouse-config.error";
import validateConfig from "src/utils/validate-config";

import type { ClickhouseConfig } from "src/types/clickhouse.config";

describe("validateConfig", () => {
	const validConfig: ClickhouseConfig = {
		url: "http://localhost:8123",
		username: "test_user",
		password: "test_password",
		database: "test_db",
	};

	describe("Валидация обязательных полей", () => {
		it("должен принимать валидную конфигурацию", () => {
			expect(() => validateConfig(validConfig)).not.toThrow();
		});

		it("должен выбрасывать ошибку если config не объект", () => {
			expect(() => validateConfig(null)).toThrow(ClickhouseConfigError);
			expect(() => validateConfig(undefined)).toThrow(ClickhouseConfigError);
			expect(() => validateConfig("string")).toThrow(ClickhouseConfigError);
			expect(() => validateConfig(123)).toThrow(ClickhouseConfigError);
			expect(() => validateConfig([])).toThrow(ClickhouseConfigError);
		});

		it("должен выбрасывать ошибку если отсутствует url", () => {
			const config = { ...validConfig };
			delete (config as { url?: string }).url;

			expect(() => validateConfig(config)).toThrow(ClickhouseConfigError);
			expect(() => validateConfig(config)).toThrow("must have a valid 'url' field");
		});

		it("должен выбрасывать ошибку если url не строка", () => {
			expect(() => validateConfig({ ...validConfig, url: 123 })).toThrow(ClickhouseConfigError);
			expect(() => validateConfig({ ...validConfig, url: null })).toThrow(ClickhouseConfigError);
		});

		it("должен выбрасывать ошибку если url невалидный", () => {
			expect(() => validateConfig({ ...validConfig, url: "invalid-url" })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, url: "not-a-url" })).toThrow(
				ClickhouseConfigError
			);
		});

		it("должен принимать валидный URL", () => {
			expect(() => validateConfig({ ...validConfig, url: "https://example.com" })).not.toThrow();
			expect(() => validateConfig({ ...validConfig, url: "http://127.0.0.1:8123" })).not.toThrow();
		});

		it("должен выбрасывать ошибку если отсутствует username", () => {
			const config = { ...validConfig };
			delete (config as { username?: string }).username;

			expect(() => validateConfig(config)).toThrow(ClickhouseConfigError);
			expect(() => validateConfig(config)).toThrow("must have a valid 'username' field");
		});

		it("должен выбрасывать ошибку если username не строка", () => {
			expect(() => validateConfig({ ...validConfig, username: 123 })).toThrow(ClickhouseConfigError);
		});

		it("должен выбрасывать ошибку если password равен undefined", () => {
			const config = { ...validConfig };
			delete (config as { password?: string }).password;

			expect(() => validateConfig(config)).toThrow(ClickhouseConfigError);
			expect(() => validateConfig(config)).toThrow("must have a valid 'password' field");
		});

		it("должен принимать пустую строку как password", () => {
			expect(() => validateConfig({ ...validConfig, password: "" })).not.toThrow();
		});

		it("должен выбрасывать ошибку если password не строка", () => {
			expect(() => validateConfig({ ...validConfig, password: 123 })).toThrow(ClickhouseConfigError);
			expect(() => validateConfig({ ...validConfig, password: null })).toThrow(ClickhouseConfigError);
		});

		it("должен выбрасывать ошибку если отсутствует database", () => {
			const config = { ...validConfig };
			delete (config as { database?: string }).database;

			expect(() => validateConfig(config)).toThrow(ClickhouseConfigError);
			expect(() => validateConfig(config)).toThrow("must have a valid 'database' field");
		});

		it("должен выбрасывать ошибку если database не строка", () => {
			expect(() => validateConfig({ ...validConfig, database: 123 })).toThrow(ClickhouseConfigError);
		});
	});

	describe("Валидация опциональных полей", () => {
		it("должен принимать request_timeout как положительное число", () => {
			expect(() => validateConfig({ ...validConfig, request_timeout: 5000 })).not.toThrow();
			expect(() => validateConfig({ ...validConfig, request_timeout: 1 })).not.toThrow();
		});

		it("должен выбрасывать ошибку если request_timeout не положительное число", () => {
			expect(() => validateConfig({ ...validConfig, request_timeout: 0 })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, request_timeout: -1 })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, request_timeout: "5000" })).toThrow(
				ClickhouseConfigError
			);
		});

		it("должен принимать compression как объект", () => {
			expect(() =>
				validateConfig({
					...validConfig,
					compression: { request: true, response: false },
				})
			).not.toThrow();
		});

		it("должен выбрасывать ошибку если compression не объект", () => {
			expect(() => validateConfig({ ...validConfig, compression: "string" })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, compression: null })).toThrow(
				ClickhouseConfigError
			);
		});

		it("должен валидировать compression.request как boolean", () => {
			expect(() =>
				validateConfig({
					...validConfig,
					compression: { request: true },
				})
			).not.toThrow();
			expect(() =>
				validateConfig({
					...validConfig,
					compression: { request: false },
				})
			).not.toThrow();
			expect(() =>
				validateConfig({
					...validConfig,
					compression: { request: "true" },
				})
			).toThrow(ClickhouseConfigError);
		});

		it("должен валидировать compression.response как boolean", () => {
			expect(() =>
				validateConfig({
					...validConfig,
					compression: { response: true },
				})
			).not.toThrow();
			expect(() =>
				validateConfig({
					...validConfig,
					compression: { response: false },
				})
			).not.toThrow();
			expect(() =>
				validateConfig({
					...validConfig,
					compression: { response: "true" },
				})
			).toThrow(ClickhouseConfigError);
		});

		it("должен принимать max_open_connections как положительное число", () => {
			expect(() => validateConfig({ ...validConfig, max_open_connections: 10 })).not.toThrow();
		});

		it("должен выбрасывать ошибку если max_open_connections не положительное число", () => {
			expect(() => validateConfig({ ...validConfig, max_open_connections: 0 })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, max_open_connections: -1 })).toThrow(
				ClickhouseConfigError
			);
		});

		it("должен принимать application как строку", () => {
			expect(() => validateConfig({ ...validConfig, application: "my-app" })).not.toThrow();
		});

		it("должен выбрасывать ошибку если application не строка", () => {
			expect(() => validateConfig({ ...validConfig, application: 123 })).toThrow(
				ClickhouseConfigError
			);
		});

		it("должен принимать session_timeout как положительное число", () => {
			expect(() => validateConfig({ ...validConfig, session_timeout: 30000 })).not.toThrow();
		});

		it("должен выбрасывать ошибку если session_timeout не положительное число", () => {
			expect(() => validateConfig({ ...validConfig, session_timeout: 0 })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, session_timeout: -1 })).toThrow(
				ClickhouseConfigError
			);
		});

		it("должен принимать keep_alive как boolean", () => {
			expect(() => validateConfig({ ...validConfig, keep_alive: true })).not.toThrow();
			expect(() => validateConfig({ ...validConfig, keep_alive: false })).not.toThrow();
		});

		it("должен выбрасывать ошибку если keep_alive не boolean", () => {
			expect(() => validateConfig({ ...validConfig, keep_alive: "true" })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, keep_alive: 1 })).toThrow(ClickhouseConfigError);
		});

		it("должен принимать retry как объект", () => {
			expect(() =>
				validateConfig({
					...validConfig,
					retry: { maxAttempts: 3, delay: 1000 },
				})
			).not.toThrow();
		});

		it("должен выбрасывать ошибку если retry не объект", () => {
			expect(() => validateConfig({ ...validConfig, retry: "string" })).toThrow(ClickhouseConfigError);
			expect(() => validateConfig({ ...validConfig, retry: null })).toThrow(ClickhouseConfigError);
		});

		it("должен валидировать retry.maxAttempts как положительное число", () => {
			expect(() =>
				validateConfig({
					...validConfig,
					retry: { maxAttempts: 5 },
				})
			).not.toThrow();
			expect(() =>
				validateConfig({
					...validConfig,
					retry: { maxAttempts: 0 },
				})
			).toThrow(ClickhouseConfigError);
			expect(() =>
				validateConfig({
					...validConfig,
					retry: { maxAttempts: -1 },
				})
			).toThrow(ClickhouseConfigError);
		});

		it("должен валидировать retry.delay как положительное число", () => {
			expect(() =>
				validateConfig({
					...validConfig,
					retry: { delay: 1000 },
				})
			).not.toThrow();
			expect(() =>
				validateConfig({
					...validConfig,
					retry: { delay: 0 },
				})
			).toThrow(ClickhouseConfigError);
			expect(() =>
				validateConfig({
					...validConfig,
					retry: { delay: -1 },
				})
			).toThrow(ClickhouseConfigError);
		});

		it("должен принимать settings как объект", () => {
			expect(() =>
				validateConfig({
					...validConfig,
					settings: { max_execution_time: 60 },
				})
			).not.toThrow();
		});

		it("должен выбрасывать ошибку если settings не объект", () => {
			expect(() => validateConfig({ ...validConfig, settings: "string" })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, settings: null })).toThrow(ClickhouseConfigError);
		});

		it("должен принимать migrationsPath как непустую строку", () => {
			expect(() =>
				validateConfig({ ...validConfig, migrationsPath: "/absolute/path/migrations" })
			).not.toThrow();
			expect(() => validateConfig({ ...validConfig, migrationsPath: "src/migrations" })).not.toThrow();
		});

		it("должен выбрасывать ошибку если migrationsPath пустая строка", () => {
			expect(() => validateConfig({ ...validConfig, migrationsPath: "" })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, migrationsPath: "   " })).toThrow(
				ClickhouseConfigError
			);
		});

		it("должен выбрасывать ошибку если migrationsPath не строка", () => {
			expect(() => validateConfig({ ...validConfig, migrationsPath: 123 })).toThrow(
				ClickhouseConfigError
			);
			expect(() => validateConfig({ ...validConfig, migrationsPath: null })).toThrow(
				ClickhouseConfigError
			);
		});
	});

	describe("Type assertion", () => {
		it("должен выполнять type assertion при успешной валидации", () => {
			const config: unknown = validConfig;

			validateConfig(config);

			// После валидации TypeScript должен знать, что config это ClickhouseConfig
			const typedConfig: ClickhouseConfig = config;
			expect(typedConfig.url).toBe(validConfig.url);
		});
	});

	describe("Сообщения об ошибках", () => {
		it("должен включать оригинальный config в ошибку", () => {
			const invalidConfig = { url: "invalid" };

			try {
				validateConfig(invalidConfig);
			} catch (error) {
				expect(error).toBeInstanceOf(ClickhouseConfigError);
				expect((error as ClickhouseConfigError).config).toBe(invalidConfig);
			}
		});
	});
});
