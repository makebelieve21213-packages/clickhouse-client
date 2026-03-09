import { Injectable } from "@nestjs/common";
import ClickhouseError from "src/errors/clickhouse.error";
import ClickhouseConnectionService from "src/main/services/clickhouse-connection.service";

// Сервис управления запросами к базе данных
@Injectable()
export default class ClickhouseQueryService {
	constructor(private readonly connectionService: ClickhouseConnectionService) {}

	private get client() {
		return this.connectionService.client;
	}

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
	async exec(
		sql: string,
		params?: Record<string, unknown>,
		settings?: Record<string, unknown>
	): Promise<void> {
		if (!this.client) {
			throw new ClickhouseError("Clickhouse client is not initialized");
		}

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
}
