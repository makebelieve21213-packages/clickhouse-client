import { ClickHouseClient, createClient } from "@clickhouse/client";
import { LoggerService } from "@makebelieve21213-packages/logger";
import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { CLICKHOUSE_CONFIG_TOKEN } from "src/utils/injections";

import type { ClickhouseConfig } from "src/types/clickhouse.config";

// Сервис управления соединением к базе данных
@Injectable()
export default class ClickhouseConnectionService implements OnModuleInit, OnModuleDestroy {
	static client: ClickHouseClient | undefined = undefined;

	constructor(
		@Inject(CLICKHOUSE_CONFIG_TOKEN)
		readonly clickhouseConfig: ClickhouseConfig,
		private readonly loggerService: LoggerService
	) {
		this.loggerService.setContext(ClickhouseConnectionService.name);
	}

	get client() {
		return ClickhouseConnectionService.client;
	}

	onModuleInit() {
		if (!ClickhouseConnectionService.client) {
			const clientConfig: Record<string, unknown> = {
				url: this.clickhouseConfig.url,
				username: this.clickhouseConfig.username,
				password: this.clickhouseConfig.password,
				database: this.clickhouseConfig.database,
			};

			if (this.clickhouseConfig.request_timeout) {
				clientConfig.request_timeout = this.clickhouseConfig.request_timeout;
			}

			if (this.clickhouseConfig.compression) {
				clientConfig.compression = this.clickhouseConfig.compression;
			}

			if (this.clickhouseConfig.max_open_connections) {
				clientConfig.max_open_connections = this.clickhouseConfig.max_open_connections;
			}

			if (this.clickhouseConfig.application) {
				clientConfig.application = this.clickhouseConfig.application;
			}

			if (this.clickhouseConfig.session_timeout) {
				clientConfig.session_timeout = this.clickhouseConfig.session_timeout;
			}

			if (this.clickhouseConfig.keep_alive !== undefined) {
				clientConfig.keep_alive = this.clickhouseConfig.keep_alive;
			}

			if (this.clickhouseConfig.settings) {
				clientConfig.settings = this.clickhouseConfig.settings;
			}

			ClickhouseConnectionService.client = createClient(clientConfig);

			this.loggerService.log("Starting Clickhouse client");

			process.on("SIGINT", this.shutdown.bind(this));
			process.on("SIGTERM", this.shutdown.bind(this));
		}
	}

	async onModuleDestroy() {
		this.loggerService.log("Clickhouse client is closed");
		await this.shutdown();
	}

	async shutdown(): Promise<void> {
		await ClickhouseConnectionService.client?.close();

		ClickhouseConnectionService.client = undefined;
		process.exit(0);
	}
}
