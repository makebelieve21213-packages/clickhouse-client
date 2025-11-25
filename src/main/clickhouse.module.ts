import { LoggerModule } from "@makebelieve21213-packages/logger";
import { DynamicModule, Global, Module, Type } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import ClickhouseClientService from "src/main/clickhouse.service";
import { CLICKHOUSE_CONFIG_TOKEN } from "src/utils/injections";
import validateConfig from "src/utils/validate-config";

import type { InjectionToken } from "@nestjs/common";
import type { ClickhouseConfig } from "src/types/clickhouse.config";

// Модуль работы с клиентом Clickhouse
@Global()
@Module({})
export default class ClickhouseClientModule {
	// Статический метод для настройки модуля с конфигурацией через forRootAsync
	static forRootAsync(options: {
		imports?: Type<unknown>[];
		useFactory: (...args: unknown[]) => Promise<ClickhouseConfig> | ClickhouseConfig;
		inject?: InjectionToken[];
	}): DynamicModule {
		return {
			module: ClickhouseClientModule,
			imports: [ConfigModule, LoggerModule, ...(options.imports || [])],
			providers: [
				{
					provide: CLICKHOUSE_CONFIG_TOKEN,
					useFactory: async (...args: unknown[]) => {
						const config = await options.useFactory(...args);
						validateConfig(config);
						return config;
					},
					inject: options.inject || [],
				},
				ClickhouseClientService,
			],
			exports: [ClickhouseClientService],
		};
	}
}
