// Пользовательская ошибка для ClickHouse клиента
export default class ClickhouseError extends Error {
	constructor(readonly message: string) {
		super(message);

		this.name = "ClickhouseError";
		Error.captureStackTrace(this, this.constructor);
	}

	// Преобразует ошибку из Error или unknown в ClickhouseError
	static fromError(error: Error | unknown, defaultMessage?: string): ClickhouseError {
		if (error instanceof ClickhouseError) {
			return error;
		}

		if (error instanceof Error) {
			return new ClickhouseError(error.message || defaultMessage || "ClickHouse client error");
		}

		return new ClickhouseError(defaultMessage || String(error) || "ClickHouse client error");
	}
}
