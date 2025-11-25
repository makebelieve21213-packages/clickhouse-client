import ClickhouseError from "src/errors/clickhouse.error";

// Ошибка таймаута
export default class ClickhouseTimeoutError extends ClickhouseError {
	constructor(
		message: string,
		readonly timeout?: number
	) {
		super(message);
		this.name = "ClickhouseTimeoutError";
	}
}
