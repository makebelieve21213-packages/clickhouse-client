import { Injectable } from "@nestjs/common";
import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseQueryService from "src/main/services/clickhouse-query.service";

import type { TableSchemaColumn } from "src/types/table-schema";

// Сервис управления оптимизацией таблиц (включая партиции)
@Injectable()
export default class ClickhouseTableService {
	constructor(
		private readonly connectionService: ClickhouseConnectionService,
		private readonly queryService: ClickhouseQueryService
	) {}

	private get client() {
		return this.connectionService.client;
	}

	async dropPartition(tableName: string, partition: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} DROP PARTITION '${partition}'`,
		});
	}

	async attachPartition(tableName: string, partition: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} ATTACH PARTITION '${partition}'`,
		});
	}

	async detachPartition(tableName: string, partition: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} DETACH PARTITION '${partition}'`,
		});
	}

	async optimizeTable(tableName: string, final: boolean = false): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		const finalClause = final ? " FINAL" : "";
		await this.client.exec({
			query: `OPTIMIZE TABLE ${tableName}${finalClause}`,
		});
	}

	async getTables(database?: string): Promise<string[]> {
		const db = database || this.connectionService.clickhouseConfig.database;
		const result = await this.queryService.query<{ name: string }>(
			`SELECT name FROM system.tables WHERE database = {database:String}`,
			{ database: db }
		);

		return result.map((row) => row.name);
	}

	async getTableSchema(tableName: string): Promise<TableSchemaColumn[]> {
		return await this.queryService.query(
			`SELECT name, type, default_kind, default_expression, comment, codec_expression, ttl_expression FROM system.columns WHERE table = {tableName:String} AND database = {database:String} ORDER BY position`,
			{
				tableName: tableName,
				database: this.connectionService.clickhouseConfig.database,
			}
		);
	}

	async getPartitions(tableName: string): Promise<string[]> {
		const result = await this.queryService.query<{ partition: string }>(
			`SELECT DISTINCT partition FROM system.parts WHERE table = {tableName:String} AND database = {database:String} AND active = 1`,
			{
				tableName: tableName,
				database: this.connectionService.clickhouseConfig.database,
			}
		);

		return result.map((row) => row.partition).filter((p) => p);
	}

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

	async delete(tableName: string, where: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `ALTER TABLE ${tableName} DELETE WHERE ${where}`,
		});
	}
}
