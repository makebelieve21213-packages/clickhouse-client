import { LoggerModule } from "@makebelieve21213-packages/logger";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import ClickhouseClientModule from "src/main/clickhouse.module";
import ClickhouseClientService from "src/main/clickhouse.service";
import { CLICKHOUSE_CONFIG_TOKEN } from "src/utils/injections";

import type { TestingModule } from "@nestjs/testing";
import type { ClickhouseConfig } from "src/types/clickhouse.config";

describe("ClickhouseClientModule", () => {
	let module: TestingModule;
	let clickhouseService: ClickhouseClientService;
	let configService: ConfigService;
	let mockProcessExit: jest.SpyInstance;

	const mockClickhouseConfig: ClickhouseConfig = {
		url: "http://test-clickhouse:8123",
		username: "test_user",
		password: "test_password",
		database: "test_db",
	};

	beforeEach(async () => {
		// Мокаем process.exit чтобы избежать завершения процесса Jest
		mockProcessExit = jest.spyOn(process, "exit").mockImplementation(() => {
			throw new Error("process.exit called");
		});

		module = await Test.createTestingModule({
			imports: [
				ConfigModule.forRoot({
					isGlobal: true,
				}),
				LoggerModule,
				ClickhouseClientModule.forRootAsync({
					imports: [ConfigModule],
					useFactory: () => mockClickhouseConfig,
					inject: [],
				}),
			],
		}).compile();

		clickhouseService = module.get<ClickhouseClientService>(ClickhouseClientService);
		configService = module.get<ConfigService>(ConfigService);
	});

	afterEach(async () => {
		// Восстанавливаем process.exit перед закрытием модуля
		if (module) {
			try {
				await module.close();
			} catch (error) {
				// Игнорируем ошибку от process.exit
				if (error instanceof Error && error.message === "process.exit called") {
					// Ожидаемая ошибка, игнорируем
				} else {
					throw error;
				}
			}
		}
		if (mockProcessExit) {
			mockProcessExit.mockRestore();
		}
	});

	describe("Module Creation", () => {
		it("должен создать модуль без ошибок", () => {
			expect(module).toBeDefined();
		});

		it("должен быть помечен декоратором @Global", () => {
			const moduleString = ClickhouseClientModule.toString();
			const hasGlobalDecorator =
				moduleString.includes("Global") ||
				Reflect.getMetadataKeys(ClickhouseClientModule).some((key) =>
					key.toString().toLowerCase().includes("global")
				);

			expect(hasGlobalDecorator).toBe(true);
		});
	});

	describe("Providers Registration", () => {
		it("должен зарегистрировать ClickhouseClientService как провайдер", () => {
			expect(clickhouseService).toBeDefined();
			expect(clickhouseService).toBeInstanceOf(ClickhouseClientService);
		});

		it("должен зарегистрировать ConfigService через ConfigModule", () => {
			expect(configService).toBeDefined();
			expect(configService).toBeInstanceOf(ConfigService);
		});

		it("должен создать только один экземпляр ClickhouseClientService (singleton)", () => {
			const secondInstance = module.get<ClickhouseClientService>(ClickhouseClientService);
			expect(clickhouseService).toBe(secondInstance);
		});

		it("должен зарегистрировать CLICKHOUSE_CONFIG_TOKEN с правильной конфигурацией", () => {
			const config = module.get<ClickhouseConfig>(CLICKHOUSE_CONFIG_TOKEN);
			expect(config).toBeDefined();
			expect(config.url).toBe(mockClickhouseConfig.url);
			expect(config.username).toBe(mockClickhouseConfig.username);
			expect(config.password).toBe(mockClickhouseConfig.password);
			expect(config.database).toBe(mockClickhouseConfig.database);
		});
	});

	describe("Service Export", () => {
		it("должен экспортировать ClickhouseClientService и делать его доступным для внедрения зависимостей", async () => {
			const testModule = await Test.createTestingModule({
				imports: [
					ConfigModule.forRoot({
						isGlobal: true,
					}),
					LoggerModule,
					ClickhouseClientModule.forRootAsync({
						imports: [ConfigModule],
						useFactory: () => mockClickhouseConfig,
						inject: [],
					}),
				],
				providers: [
					{
						provide: "TestService",
						useFactory: (clickhouseService: ClickhouseClientService) => {
							return {
								clickhouseService,
								hasClickhouseService: () => Boolean(clickhouseService),
								canExec: () => typeof clickhouseService.exec === "function",
								canQuery: () => typeof clickhouseService.query === "function",
								canInsert: () => typeof clickhouseService.insert === "function",
							};
						},
						inject: [ClickhouseClientService],
					},
				],
			}).compile();

			const testService = testModule.get("TestService");

			expect(testService.clickhouseService).toBeInstanceOf(ClickhouseClientService);
			expect(testService.hasClickhouseService()).toBe(true);
			expect(testService.canExec()).toBe(true);
			expect(testService.canQuery()).toBe(true);
			expect(testService.canInsert()).toBe(true);

			try {
				await testModule.close();
			} catch (error) {
				if (error instanceof Error && error.message === "process.exit called") {
					// Ожидаемая ошибка, игнорируем
				} else {
					throw error;
				}
			}
		});
	});

	describe("Configuration Integration", () => {
		it("должен передать конфигурацию в ClickhouseClientService", () => {
			expect(clickhouseService["clickhouseConfig"]).toBeDefined();
			expect(clickhouseService["clickhouseConfig"].url).toBe(mockClickhouseConfig.url);
			expect(clickhouseService["clickhouseConfig"].username).toBe(mockClickhouseConfig.username);
			expect(clickhouseService["clickhouseConfig"].password).toBe(mockClickhouseConfig.password);
			expect(clickhouseService["clickhouseConfig"].database).toBe(mockClickhouseConfig.database);
		});

		it("должен работать с различными конфигурациями", async () => {
			const customConfig: ClickhouseConfig = {
				url: "http://custom-clickhouse:8080",
				username: "custom_user",
				password: "custom_password",
				database: "custom_db",
			};

			const customModule = await Test.createTestingModule({
				imports: [
					ConfigModule.forRoot({
						isGlobal: true,
					}),
					LoggerModule,
					ClickhouseClientModule.forRootAsync({
						imports: [ConfigModule],
						useFactory: () => customConfig,
						inject: [],
					}),
				],
			}).compile();

			const customService = customModule.get<ClickhouseClientService>(ClickhouseClientService);
			expect(customService["clickhouseConfig"].url).toBe(customConfig.url);
			expect(customService["clickhouseConfig"].username).toBe(customConfig.username);
			expect(customService["clickhouseConfig"].password).toBe(customConfig.password);
			expect(customService["clickhouseConfig"].database).toBe(customConfig.database);

			try {
				await customModule.close();
			} catch (error) {
				if (error instanceof Error && error.message === "process.exit called") {
					// Ожидаемая ошибка, игнорируем
				} else {
					throw error;
				}
			}
		});
	});

	describe("Global Module Behavior", () => {
		it("должен экспортировать сервис для использования в других модулях через DI", async () => {
			const testModule = await Test.createTestingModule({
				imports: [
					ConfigModule.forRoot({
						isGlobal: true,
					}),
					LoggerModule,
					ClickhouseClientModule.forRootAsync({
						imports: [ConfigModule],
						useFactory: () => mockClickhouseConfig,
						inject: [],
					}),
				],
				providers: [
					{
						provide: "TestServiceConsumer",
						useFactory: (clickhouseService: ClickhouseClientService) => {
							return {
								clickhouseService,
								canUseClickhouse: () => Boolean(clickhouseService),
								getServiceName: () => clickhouseService.constructor.name,
							};
						},
						inject: [ClickhouseClientService],
					},
				],
			}).compile();

			const testServiceConsumer = testModule.get("TestServiceConsumer");

			expect(testServiceConsumer).toBeDefined();
			expect(testServiceConsumer.clickhouseService).toBeInstanceOf(ClickhouseClientService);
			expect(testServiceConsumer.canUseClickhouse()).toBe(true);
			expect(testServiceConsumer.getServiceName()).toBe("ClickhouseClientService");

			try {
				await testModule.close();
			} catch (error) {
				if (error instanceof Error && error.message === "process.exit called") {
					// Ожидаемая ошибка, игнорируем
				} else {
					throw error;
				}
			}
		});
	});

	describe("Service Initialization", () => {
		it("должен правильно инициализировать ClickhouseClientService с зависимостями", () => {
			expect(clickhouseService).toBeDefined();
			expect(clickhouseService["clickhouseConfig"]).toBeDefined();
			expect(clickhouseService["clickhouseConfig"].url).toBe(mockClickhouseConfig.url);
		});

		it("должен инициализировать сервис с доступными методами интерфейса", () => {
			expect(typeof clickhouseService.exec).toBe("function");
			expect(typeof clickhouseService.query).toBe("function");
			expect(typeof clickhouseService.insert).toBe("function");
			expect(typeof clickhouseService.onModuleInit).toBe("function");
			expect(typeof clickhouseService.onModuleDestroy).toBe("function");
		});
	});

	describe("Module Dependencies", () => {
		it("должен корректно разрешить все зависимости модуля", () => {
			expect(() => module.get<ClickhouseClientService>(ClickhouseClientService)).not.toThrow();
			expect(() => module.get<ConfigService>(ConfigService)).not.toThrow();
			expect(() => module.get<ClickhouseConfig>(CLICKHOUSE_CONFIG_TOKEN)).not.toThrow();
		});
	});

	describe("Module Lifecycle", () => {
		it("должен корректно завершить работу при закрытии модуля", async () => {
			const lifecycleModule = await Test.createTestingModule({
				imports: [
					ConfigModule.forRoot({
						isGlobal: true,
					}),
					LoggerModule,
					ClickhouseClientModule.forRootAsync({
						imports: [ConfigModule],
						useFactory: () => mockClickhouseConfig,
						inject: [],
					}),
				],
			}).compile();

			const lifecycleService = lifecycleModule.get<ClickhouseClientService>(ClickhouseClientService);
			expect(lifecycleService).toBeDefined();

			try {
				await lifecycleModule.close();
			} catch (error) {
				if (error instanceof Error && error.message === "process.exit called") {
					// Ожидаемая ошибка, игнорируем
				} else {
					throw error;
				}
			}
		});
	});

	describe("forRootAsync", () => {
		it("должен создать динамический модуль с правильной структурой", () => {
			const dynamicModule = ClickhouseClientModule.forRootAsync({
				imports: [ConfigModule],
				useFactory: () => mockClickhouseConfig,
				inject: [],
			});

			expect(dynamicModule).toBeDefined();
			expect(dynamicModule.module).toBe(ClickhouseClientModule);
			expect(dynamicModule.imports).toContain(ConfigModule);
			expect(dynamicModule.imports).toContain(LoggerModule);
			expect(dynamicModule.providers).toBeDefined();
			expect(dynamicModule.exports).toContain(ClickhouseClientService);
		});

		it("должен работать без указания imports", () => {
			const dynamicModule = ClickhouseClientModule.forRootAsync({
				useFactory: () => mockClickhouseConfig,
			});

			expect(dynamicModule).toBeDefined();
			expect(dynamicModule.imports).toContain(ConfigModule);
			expect(dynamicModule.imports).toContain(LoggerModule);
		});

		it("должен работать с асинхронной useFactory", async () => {
			const asyncConfig = Promise.resolve(mockClickhouseConfig);

			const dynamicModule = ClickhouseClientModule.forRootAsync({
				useFactory: async () => await asyncConfig,
			});

			expect(dynamicModule).toBeDefined();

			const testModule = await Test.createTestingModule({
				imports: [
					ConfigModule.forRoot({
						isGlobal: true,
					}),
					LoggerModule,
					dynamicModule,
				],
			}).compile();

			const service = testModule.get<ClickhouseClientService>(ClickhouseClientService);
			expect(service).toBeDefined();

			try {
				await testModule.close();
			} catch (error) {
				if (error instanceof Error && error.message === "process.exit called") {
					// Ожидаемая ошибка, игнорируем
				} else {
					throw error;
				}
			}
		});

		it("должен добавить дополнительные imports в массив imports", () => {
			class TestModule {}

			const dynamicModule = ClickhouseClientModule.forRootAsync({
				imports: [TestModule],
				useFactory: () => mockClickhouseConfig,
				inject: [],
			});

			expect(dynamicModule.imports).toContain(ConfigModule);
			expect(dynamicModule.imports).toContain(LoggerModule);
			expect(dynamicModule.imports).toContain(TestModule);
		});

		it("должен использовать inject массив при передаче", () => {
			const dynamicModule = ClickhouseClientModule.forRootAsync({
				imports: [ConfigModule],
				useFactory: () => mockClickhouseConfig,
				inject: [ConfigService],
			});

			expect(dynamicModule).toBeDefined();
			expect(dynamicModule.providers).toBeDefined();

			const configProvider = dynamicModule.providers?.find(
				(provider) =>
					typeof provider === "object" &&
					provider !== null &&
					"provide" in provider &&
					provider.provide === CLICKHOUSE_CONFIG_TOKEN
			) as { inject?: unknown[] };

			expect(configProvider).toBeDefined();
			expect(configProvider.inject).toEqual([ConfigService]);
		});

		it("должен использовать пустой массив inject если не передан", () => {
			const dynamicModule = ClickhouseClientModule.forRootAsync({
				useFactory: () => mockClickhouseConfig,
			});

			expect(dynamicModule).toBeDefined();
			expect(dynamicModule.providers).toBeDefined();

			const configProvider = dynamicModule.providers?.find(
				(provider) =>
					typeof provider === "object" &&
					provider !== null &&
					"provide" in provider &&
					provider.provide === CLICKHOUSE_CONFIG_TOKEN
			) as { inject?: unknown[] };

			expect(configProvider).toBeDefined();
			expect(configProvider.inject).toEqual([]);
		});
	});
});
