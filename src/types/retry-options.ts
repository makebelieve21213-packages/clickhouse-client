// Опции для retry механизма
export interface RetryOptions {
	maxAttempts?: number;
	delay?: number;
	exponentialBackoff?: boolean;
	retryableErrors?: Array<new (message: string) => Error>;
}
