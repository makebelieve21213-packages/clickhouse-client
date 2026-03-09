import { Injectable } from "@nestjs/common";
import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";

// Сервис управления вставкой данных
@Injectable()
export default class ClickhouseInsertService {
	constructor(private readonly connectionService: ClickhouseConnectionService) {}

	private get client() {
		return this.connectionService.client;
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
	): Promise<void> {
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
}
