import ClickhouseError from "src/errors/clickhouse.error";

// Ошибка валидации конфигурации
export default class ClickhouseConfigError extends ClickhouseError {
	constructor(
		message: string,
		readonly config?: unknown
	) {
		super(message);
		this.name = "ClickhouseConfigError";
	}
}
