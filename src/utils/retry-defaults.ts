import ClickhouseConnectionError from "src/errors/clickhouse-connection.error";
import ClickhouseTimeoutError from "src/errors/clickhouse-timeout.error";

import type { RetryOptions } from "src/types/retry-options";

// Опции по умолчанию для retry
export const DEFAULT_RETRY_OPTIONS: Required<RetryOptions> = {
	maxAttempts: 3,
	delay: 1000,
	exponentialBackoff: true,
	retryableErrors: [ClickhouseConnectionError, ClickhouseTimeoutError],
};
