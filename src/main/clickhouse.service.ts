import { ClickHouseClient, createClient } from "@clickhouse/client";
import { LoggerService } from "@makebelieve21213-packages/logger";
import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import ClickhouseError from "src/errors/clickhouse.error";
import { CLICKHOUSE_CONFIG_TOKEN } from "src/utils/injections";
import { applyMigrations, getMigrationStatus } from "src/utils/migrations";

import type { ClickhouseConfig } from "src/types/clickhouse.config";
import type { MigrationStatus } from "src/types/migration-status";

// Сервис по работе с клиентом Clickhouse
@Injectable()
export default class ClickhouseClientService implements OnModuleInit, OnModuleDestroy {
	private static client: ClickHouseClient | undefined = undefined;

	constructor(
		@Inject(CLICKHOUSE_CONFIG_TOKEN)
		private readonly clickhouseConfig: ClickhouseConfig,
		private readonly loggerService: LoggerService
	) {
		this.loggerService.setContext(ClickhouseClientService.name);
	}

	get client() {
		return ClickhouseClientService.client;
	}

	onModuleInit() {
		if (!ClickhouseClientService.client) {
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

			ClickhouseClientService.client = createClient(clientConfig);

			this.loggerService.log("Starting Clickhouse client");

			process.on("SIGINT", this.shutdown);
			process.on("SIGTERM", this.shutdown);
		}
	}

	async onModuleDestroy() {
		this.loggerService.log("Clickhouse client is closed");
		await this.shutdown();
	}

	// Graceful завершение процесса и отключение от Clickhouse
	private async shutdown() {
		await ClickhouseClientService.client?.close();

		ClickhouseClientService.client = undefined;
		process.exit(0);
	}

	// Проверка доступности ClickHouse
	async healthCheck(): Promise<boolean> {
		if (!this.client) {
			return false;
		}

		try {
			await this.client.query({
				query: "SELECT 1",
				format: "JSON",
			});
			return true;
		} catch {
			return false;
		}
	}

	/**
	 * Выполнить SQL строку.
	 * Он рассчитан на выполнение любой корректной SQL строки.
	 */
	async exec(sql: string, params?: Record<string, unknown>, settings?: Record<string, unknown>) {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		// Необходимо разбить по ;, так как Clickhouse поддерживает только одну операцию
		const queries = sql
			.split(";")
			.map((q) => q.trim())
			.filter((q) => q.length);

		for (const query of queries) {
			await this.client.exec({
				query: query,
				query_params: params,
				clickhouse_settings: settings as Record<string, string | number | boolean>,
			});
		}
	}

	/**
	 * Выполнить произвольный запрос и вернуть все строки.
	 * Он рассчитан для SELECT ... FORMAT JSON запроса
	 */
	async query<T>(
		sql: string,
		params?: Record<string, unknown>,
		format: "JSON" | "JSONEachRow" | "CSV" = "JSON",
		settings?: Record<string, unknown>
	): Promise<T[]> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const result = await this.client.query({
			query: sql,
			format: format as "JSON" | "JSONEachRow" | "CSV",
			query_params: params,
			clickhouse_settings: settings as Record<string, string | number | boolean>,
		});

		if (format === "JSON") {
			if (!result) {
				return [];
			}
			const jsonResult = await result.json();
			const data = Array.isArray(jsonResult)
				? (jsonResult as T[])
				: (jsonResult as { data?: T[] })?.data || [];
			return data;
		}

		const text = await result.text();
		if (format === "JSONEachRow") {
			return text
				.split("\n")
				.filter((line) => line.trim())
				.map((line) => JSON.parse(line) as T);
		}

		throw new ClickhouseError(`Format ${format} is not supported for query method`);
	}

	// Потоковая обработка результатов запроса
	async *queryStream<T>(
		sql: string,
		params?: Record<string, unknown>,
		settings?: Record<string, unknown>
	): AsyncIterable<T> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const stream = this.client.query({
			query: sql,
			format: "JSONEachRow",
			query_params: params,
			clickhouse_settings: settings as Record<string, string | number | boolean>,
		});

		const streamResult = await stream;
		const textStream = streamResult.stream();

		let buffer = "";
		for await (const chunk of textStream) {
			buffer += chunk.toString();
			const lines = buffer.split("\n");
			buffer = lines.pop() || "";

			for (const line of lines) {
				if (line.trim()) {
					try {
						yield JSON.parse(line) as T;
					} catch {
						// Игнорируем некорректные строки
					}
				}
			}
		}

		if (buffer.trim()) {
			try {
				yield JSON.parse(buffer) as T;
			} catch {
				// Игнорируем некорректные строки
			}
		}
	}

	/**
	 * Вставить данные.
	 * Он рассчитан на вставку массива объектов в указанную таблицу.
	 * Важно: необходимо проверить на полное совпадение ключей объекта и наименований колонок указанной таблицы.
	 */
	async insert<T>(
		tableName: string,
		rows: T[],
		format: "JSONEachRow" | "JSON" | "CSV" = "JSONEachRow"
	) {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const data = rows.filter((r) => r !== null && r !== undefined);

		await this.client.insert({
			table: tableName,
			format: format as "JSONEachRow" | "JSON" | "CSV",
			values: data,
		});
	}

	// Batch insert с автоматическим разбиением на батчи
	async insertBatch<T>(
		tableName: string,
		rows: T[],
		batchSize: number = 10000,
		format: "JSONEachRow" | "JSON" | "CSV" = "JSONEachRow"
	): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const data = rows.filter((r) => r !== null && r !== undefined);

		for (let i = 0; i < data.length; i += batchSize) {
			const batch = data.slice(i, i + batchSize);
			await this.client.insert({
				table: tableName,
				format: format as "JSONEachRow" | "JSON" | "CSV",
				values: batch,
			});
		}
	}

	// Async insert с поддержкой ASYNC INSERT
	async insertAsync<T>(
		tableName: string,
		rows: T[],
		waitForAsyncInsert: boolean = false,
		format: "JSONEachRow" | "JSON" | "CSV" = "JSONEachRow"
	): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const data = rows.filter((r) => r !== null && r !== undefined);

		await this.client.insert({
			table: tableName,
			format: format as "JSONEachRow" | "JSON" | "CSV",
			values: data,
			clickhouse_settings: {
				async_insert: 1,
				wait_for_async_insert: waitForAsyncInsert ? 1 : 0,
			},
		});
	}

	// Удалить партицию таблицы
	async dropPartition(tableName: string, partition: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} DROP PARTITION '${partition}'`,
		});
	}

	// Присоединить партицию таблицы
	async attachPartition(tableName: string, partition: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} ATTACH PARTITION '${partition}'`,
		});
	}

	// Отсоединить партицию таблицы
	async detachPartition(tableName: string, partition: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} DETACH PARTITION '${partition}'`,
		});
	}

	// Оптимизировать таблицу
	async optimizeTable(tableName: string, final: boolean = false): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const finalClause = final ? " FINAL" : "";
		await this.client.exec({
			query: `OPTIMIZE TABLE ${tableName}${finalClause}`,
		});
	}

	// Получить список таблиц в базе данных
	async getTables(database?: string): Promise<string[]> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const db = database || this.clickhouseConfig.database;
		const result = await this.query<{ name: string }>(
			`SELECT name FROM system.tables WHERE database = {database:String}`,
			{ database: db }
		);

		return result.map((row) => row.name);
	}

	// Получить схему таблицы
	async getTableSchema(tableName: string): Promise<
		Array<{
			name: string;
			type: string;
			default_kind: string;
			default_expression: string;
			comment: string;
			codec_expression: string;
			ttl_expression: string;
		}>
	> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		return await this.query(
			`SELECT name, type, default_kind, default_expression, comment, codec_expression, ttl_expression FROM system.columns WHERE table = {tableName:String} AND database = {database:String} ORDER BY position`,
			{
				tableName: tableName,
				database: this.clickhouseConfig.database,
			}
		);
	}

	// Получить список партиций таблицы
	async getPartitions(tableName: string): Promise<string[]> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const result = await this.query<{ partition: string }>(
			`SELECT DISTINCT partition FROM system.parts WHERE table = {tableName:String} AND database = {database:String} AND active = 1`,
			{
				tableName: tableName,
				database: this.clickhouseConfig.database,
			}
		);

		return result.map((row) => row.partition).filter((p) => p);
	}

	// Обновить данные в таблице (мутация)
	async update(tableName: string, where: string, set: Record<string, unknown>): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const setClause = Object.entries(set)
			.map(([key, value]) => {
				const valueStr = typeof value === "string" ? `'${value}'` : String(value);
				return `${key} = ${valueStr}`;
			})
			.join(", ");

		await this.client.exec({
			query: `ALTER TABLE ${tableName} UPDATE ${setClause} WHERE ${where}`,
		});
	}

	// Удалить данные из таблицы (мутация)
	async delete(tableName: string, where: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} DELETE WHERE ${where}`,
		});
	}

	// Создать Materialized View
	async createMaterializedView(name: string, sql: string, engine: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE MATERIALIZED VIEW IF NOT EXISTS ${name} ENGINE = ${engine} AS ${sql}`,
		});
	}

	// Удалить Materialized View
	async dropMaterializedView(name: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `DROP VIEW IF EXISTS ${name}`,
		});
	}

	// Создать Distributed таблицу
	async createDistributedTable(
		name: string,
		cluster: string,
		localTable: string,
		shardingKey?: string
	): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const shardingClause = shardingKey ? `, sharding_key = ${shardingKey}` : "";

		await this.client.exec({
			query: `CREATE TABLE IF NOT EXISTS ${name} AS ${localTable} ENGINE = Distributed(${cluster}, ${this.clickhouseConfig.database}, ${localTable}${shardingClause})`,
		});
	}

	// Создать реплицированную таблицу
	async createReplicatedTable(
		name: string,
		zookeeperPath: string,
		schema: string,
		engine: string
	): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const replicatedEngine = engine.replace(
			"MergeTree",
			`ReplicatedMergeTree('${zookeeperPath}', '{replica}')`
		);

		await this.client.exec({
			query: `CREATE TABLE IF NOT EXISTS ${name} (${schema}) ENGINE = ${replicatedEngine}`,
		});
	}

	// Создать временную таблицу
	async createTempTable(name: string, schema: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE TEMPORARY TABLE IF NOT EXISTS ${name} (${schema})`,
		});
	}

	// Создать словарь
	async createDictionary(
		name: string,
		config: {
			source: {
				type: string;
				[key: string]: unknown;
			};
			layout: {
				type: string;
				[key: string]: unknown;
			};
			lifetime?: {
				min: number;
				max: number;
			};
			structure: {
				key: {
					name: string;
					type: string;
				};
				attributes: Array<{
					name: string;
					type: string;
					default_value?: unknown;
				}>;
			};
		}
	): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const lifetimeConfig = config.lifetime
			? `LIFETIME(MIN ${config.lifetime.min} MAX ${config.lifetime.max})`
			: "";

		const attributes = config.structure.attributes
			.map(
				(attr) =>
					`${attr.name} ${attr.type}${
						attr.default_value !== undefined ? ` DEFAULT ${String(attr.default_value)}` : ""
					}`
			)
			.join(", ");

		await this.client.exec({
			query: `CREATE DICTIONARY IF NOT EXISTS ${name} (${config.structure.key.name} ${config.structure.key.type}, ${attributes}) PRIMARY KEY ${config.structure.key.name} SOURCE(${config.source.type}(${Object.entries(
				config.source
			)
				.filter(([k]) => k !== "type")
				.map(([k, v]) => `${k} ${JSON.stringify(v)}`)
				.join(", ")})) LAYOUT(${config.layout.type}(${Object.entries(config.layout)
				.filter(([k]) => k !== "type")
				.map(([k, v]) => `${k} ${JSON.stringify(v)}`)
				.join(", ")})) ${lifetimeConfig}`,
		});
	}

	// Перезагрузить словарь
	async reloadDictionary(name: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `SYSTEM RELOAD DICTIONARY ${name}`,
		});
	}

	// Создать пользовательскую функцию
	async createFunction(name: string, sql: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE FUNCTION IF NOT EXISTS ${name} AS ${sql}`,
		});
	}

	// Создать макрос
	async createMacro(name: string, value: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE MACRO IF NOT EXISTS ${name} AS ${value}`,
		});
	}

	// Получить информацию о квотах
	async getQuotaUsage(): Promise<
		Array<{
			quota_name: string;
			quota_key: string;
			duration: number;
			max: number;
			used: number;
			quota_interval: number;
		}>
	> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		return await this.query(
			`SELECT quota_name, quota_key, duration, max, used, quota_interval FROM system.quotas_usage`
		);
	}

	// Создать бэкап таблицы
	async backupTable(tableName: string, path: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `BACKUP TABLE ${tableName} TO Disk('backups', '${path}')`,
		});
	}

	// Восстановить таблицу из бэкапа
	async restoreTable(tableName: string, path: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `RESTORE TABLE ${tableName} FROM Disk('backups', '${path}')`,
		});
	}

	// Валидация SQL запроса
	async validateQuery(sql: string): Promise<boolean> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		try {
			await this.client.exec({
				query: `EXPLAIN SYNTAX ${sql}`,
			});
			return true;
		} catch {
			return false;
		}
	}

	// Применить миграции из указанной директории
	async migrate(migrationsPath: string): Promise<void> {
		await applyMigrations(this, migrationsPath);
	}

	// Получить статус миграций
	async migrateStatus(migrationsPath: string): Promise<MigrationStatus> {
		return await getMigrationStatus(this, migrationsPath);
	}
}
