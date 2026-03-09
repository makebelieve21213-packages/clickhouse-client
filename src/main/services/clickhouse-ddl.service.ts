import { Injectable } from "@nestjs/common";
import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";

import type { DictionaryConfig } from "src/types/dictionary-config";

/**
 * Сервис DDL-операций ClickHouse: создание и удаление материализованных представлений,
 * распределённых и реплицированных таблиц, временных таблиц, словарей,
 * функций и макросов.
 */
@Injectable()
export default class ClickhouseDdlService {
	constructor(private readonly connectionService: ClickhouseConnectionService) {}

	private get client() {
		return this.connectionService.client;
	}

	async createMaterializedView(name: string, sql: string, engine: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE MATERIALIZED VIEW IF NOT EXISTS ${name} ENGINE = ${engine} AS ${sql}`,
		});
	}

	async dropMaterializedView(name: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `DROP VIEW IF EXISTS ${name}`,
		});
	}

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
			query: `CREATE TABLE IF NOT EXISTS ${name} AS ${localTable} ENGINE = Distributed(${cluster}, ${this.connectionService.clickhouseConfig.database}, ${localTable}${shardingClause})`,
		});
	}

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

	async createTempTable(name: string, schema: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE TEMPORARY TABLE IF NOT EXISTS ${name} (${schema})`,
		});
	}

	async createDictionary(name: string, config: DictionaryConfig): Promise<void> {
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

	async reloadDictionary(name: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `SYSTEM RELOAD DICTIONARY ${name}`,
		});
	}

	async createFunction(name: string, sql: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE FUNCTION IF NOT EXISTS ${name} AS ${sql}`,
		});
	}

	async createMacro(name: string, value: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `CREATE MACRO IF NOT EXISTS ${name} AS ${value}`,
		});
	}
}
