import { Injectable } from "@nestjs/common";
import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";
import ClickhouseQueryService from "src/main/services/clickhouse-query.service";

import type { QuotaUsage } from "src/types/quota-usage";

// Сервис управления восстановления
@Injectable()
export default class ClickhouseBackupService {
	constructor(
		private readonly connectionService: ClickhouseConnectionService,
		private readonly queryService: ClickhouseQueryService
	) {}

	private get client() {
		return this.connectionService.client;
	}

	async getQuotaUsage(): Promise<QuotaUsage[]> {
		return await this.queryService.query(
			`SELECT quota_name, quota_key, duration, max, used, quota_interval FROM system.quotas_usage`
		);
	}

	async backupTable(tableName: string, path: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `BACKUP TABLE ${tableName} TO Disk('backups', '${path}')`,
		});
	}

	async restoreTable(tableName: string, path: string): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

		await this.client.exec({
			query: `RESTORE TABLE ${tableName} FROM Disk('backups', '${path}')`,
		});
	}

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
}
