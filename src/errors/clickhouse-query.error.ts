import ClickhouseError from "src/errors/clickhouse.error";

// Ошибка выполнения запроса
export default class ClickhouseQueryError extends ClickhouseError {
	constructor(
		message: string,
		readonly query?: string,
		readonly cause?: Error
	) {
		super(message);
		this.name = "ClickhouseQueryError";
	}
}
