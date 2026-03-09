import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { migration as runClickhouseMigrations } from "clickhouse-migrations";
import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseBackupService from "src/main/services/clickhouse-backup.service";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseDdlService from "src/main/services/clickhouse-ddl.service";
import ClickhouseInsertService from "src/main/services/clickhouse-insert.service";
import ClickhouseQueryService from "src/main/services/clickhouse-query.service";
import ClickhouseTableService from "src/main/services/clickhouse-table.service";
import { getMigrationStatusFromMigrationsTable } from "src/utils/migrations";

import type { MigrationStatus } from "src/types/migration-status";
import type { QuotaUsage } from "src/types/quota-usage";
import type { TableSchemaColumn } from "src/types/table-schema";

// Фасад над сервисами Clickhouse
@Injectable()
export default class ClickhouseClientService implements OnModuleInit, OnModuleDestroy {
	constructor(
		private readonly connectionService: ClickhouseConnectionService,
		private readonly queryService: ClickhouseQueryService,
		private readonly insertService: ClickhouseInsertService,
		private readonly tableService: ClickhouseTableService,
		private readonly ddlService: ClickhouseDdlService,
		private readonly backupService: ClickhouseBackupService
	) {}

	get client() {
		return this.connectionService.client;
	}

	get clickhouseConfig() {
		return this.connectionService.clickhouseConfig;
	}

	onModuleInit() {
		this.connectionService.onModuleInit();
	}

	async onModuleDestroy() {
		await this.connectionService.onModuleDestroy();
	}

	// QueryService
	async healthCheck(): Promise<boolean> {
		return this.queryService.healthCheck();
	}

	async exec(
		sql: string,
		params?: Record<string, unknown>,
		settings?: Record<string, unknown>
	): Promise<void> {
		return this.queryService.exec(sql, params, settings);
	}

	async query<T>(
		sql: string,
		params?: Record<string, unknown>,
		format: "JSON" | "JSONEachRow" | "CSV" = "JSON",
		settings?: Record<string, unknown>
	): Promise<T[]> {
		return this.queryService.query<T>(sql, params, format, settings);
	}

	async *queryStream<T>(
		sql: string,
		params?: Record<string, unknown>,
		settings?: Record<string, unknown>
	): AsyncIterable<T> {
		yield* this.queryService.queryStream<T>(sql, params, settings);
	}

	// InsertService
	async insert<T>(
		tableName: string,
		rows: T[],
		format: "JSONEachRow" | "JSON" | "CSV" = "JSONEachRow"
	): Promise<void> {
		return this.insertService.insert(tableName, rows, format);
	}

	async insertBatch<T>(
		tableName: string,
		rows: T[],
		batchSize: number = 10000,
		format: "JSONEachRow" | "JSON" | "CSV" = "JSONEachRow"
	): Promise<void> {
		return this.insertService.insertBatch(tableName, rows, batchSize, format);
	}

	async insertAsync<T>(
		tableName: string,
		rows: T[],
		waitForAsyncInsert: boolean = false,
		format: "JSONEachRow" | "JSON" | "CSV" = "JSONEachRow"
	): Promise<void> {
		return this.insertService.insertAsync(tableName, rows, waitForAsyncInsert, format);
	}

	// TableService
	async dropPartition(tableName: string, partition: string): Promise<void> {
		return this.tableService.dropPartition(tableName, partition);
	}

	async attachPartition(tableName: string, partition: string): Promise<void> {
		return this.tableService.attachPartition(tableName, partition);
	}

	async detachPartition(tableName: string, partition: string): Promise<void> {
		return this.tableService.detachPartition(tableName, partition);
	}

	async optimizeTable(tableName: string, final: boolean = false): Promise<void> {
		return this.tableService.optimizeTable(tableName, final);
	}

	async getTables(database?: string): Promise<string[]> {
		return this.tableService.getTables(database);
	}

	async getTableSchema(tableName: string): Promise<TableSchemaColumn[]> {
		return this.tableService.getTableSchema(tableName);
	}

	async getPartitions(tableName: string): Promise<string[]> {
		return this.tableService.getPartitions(tableName);
	}

	async update(tableName: string, where: string, set: Record<string, unknown>): Promise<void> {
		return this.tableService.update(tableName, where, set);
	}

	async delete(tableName: string, where: string): Promise<void> {
		return this.tableService.delete(tableName, where);
	}

	// DdlService
	async createMaterializedView(name: string, sql: string, engine: string): Promise<void> {
		return this.ddlService.createMaterializedView(name, sql, engine);
	}

	async dropMaterializedView(name: string): Promise<void> {
		return this.ddlService.dropMaterializedView(name);
	}

	async createDistributedTable(
		name: string,
		cluster: string,
		localTable: string,
		shardingKey?: string
	): Promise<void> {
		return this.ddlService.createDistributedTable(name, cluster, localTable, shardingKey);
	}

	async createReplicatedTable(
		name: string,
		zookeeperPath: string,
		schema: string,
		engine: string
	): Promise<void> {
		return this.ddlService.createReplicatedTable(name, zookeeperPath, schema, engine);
	}

	async createTempTable(name: string, schema: string): Promise<void> {
		return this.ddlService.createTempTable(name, schema);
	}

	async createDictionary(
		name: string,
		config: Parameters<ClickhouseDdlService["createDictionary"]>[1]
	): Promise<void> {
		return this.ddlService.createDictionary(name, config);
	}

	async reloadDictionary(name: string): Promise<void> {
		return this.ddlService.reloadDictionary(name);
	}

	async createFunction(name: string, sql: string): Promise<void> {
		return this.ddlService.createFunction(name, sql);
	}

	async createMacro(name: string, value: string): Promise<void> {
		return this.ddlService.createMacro(name, value);
	}

	// BackupService
	async getQuotaUsage(): Promise<QuotaUsage[]> {
		return this.backupService.getQuotaUsage();
	}

	async backupTable(tableName: string, path: string): Promise<void> {
		return this.backupService.backupTable(tableName, path);
	}

	async restoreTable(tableName: string, path: string): Promise<void> {
		return this.backupService.restoreTable(tableName, path);
	}

	async validateQuery(sql: string): Promise<boolean> {
		return this.backupService.validateQuery(sql);
	}

	// Запуск миграций — использует пакет clickhouse-migrations
	async migrate(migrationsPath?: string): Promise<void> {
		const path = migrationsPath ?? this.clickhouseConfig.migrationsPath;
		if (!path) {
			throw new ClickhouseError(
				"Migrations path is required: pass it to migrate() or set migrationsPath in config"
			);
		}
		const cfg = this.clickhouseConfig;
		await runClickhouseMigrations(
			path,
			cfg.url,
			cfg.username,
			cfg.password,
			cfg.database,
			undefined,
			cfg.request_timeout ? String(cfg.request_timeout) : undefined
		);
	}

	async migrateStatus(migrationsPath?: string): Promise<MigrationStatus> {
		const path = migrationsPath ?? this.clickhouseConfig.migrationsPath;
		if (!path) {
			throw new ClickhouseError(
				"Migrations path is required: pass it to migrateStatus() or set migrationsPath in config"
			);
		}
		return await getMigrationStatusFromMigrationsTable(this, path);
	}
}
