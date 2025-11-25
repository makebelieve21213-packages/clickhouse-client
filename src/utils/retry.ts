import ClickhouseQueryError from "src/errors/clickhouse-query.error";
import { DEFAULT_RETRY_OPTIONS } from "src/utils/retry-defaults";

import type { RetryOptions } from "src/types/retry-options";

// Выполнить функцию с retry механизмом
export default async function withRetry<T>(
	fn: () => Promise<T>,
	options?: RetryOptions
): Promise<T> {
	const opts = { ...DEFAULT_RETRY_OPTIONS, ...options };
	let lastError: Error | undefined;

	for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
		try {
			return await fn();
		} catch (error: Error | unknown) {
			lastError = error instanceof Error ? error : new ClickhouseQueryError(String(error));

			// Проверяем, является ли ошибка retryable
			const isRetryable = opts.retryableErrors.some((ErrorClass) => lastError instanceof ErrorClass);

			if (!isRetryable || attempt === opts.maxAttempts) {
				throw lastError instanceof Error
					? new ClickhouseQueryError(`Retry failed after ${attempt} attempts`, undefined, lastError)
					: new ClickhouseQueryError(`Retry failed after ${attempt} attempts: ${String(lastError)}`);
			}

			// Вычисляем задержку
			const delay = opts.exponentialBackoff ? opts.delay * Math.pow(2, attempt - 1) : opts.delay;

			// Ждем перед следующей попыткой
			await new Promise((resolve) => setTimeout(resolve, delay));
		}
	}

	throw lastError || new ClickhouseQueryError("Retry failed");
}
