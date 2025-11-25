import ClickhouseError from "src/errors/clickhouse.error";

// Ошибка подключения к ClickHouse
export default class ClickhouseConnectionError extends ClickhouseError {
	constructor(
		message: string,
		readonly cause?: Error
	) {
		super(message);
		this.name = "ClickhouseConnectionError";
	}
}
