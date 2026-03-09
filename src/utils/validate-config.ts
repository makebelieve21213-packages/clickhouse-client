import ClickhouseConfigError from "src/errors/clickhouse-config.error";

import type { ClickhouseConfig } from "src/types/clickhouse.config";

// Валидация конфигурации ClickHouse
export default function validateConfig(config: unknown): asserts config is ClickhouseConfig {
	if (!config || typeof config !== "object") {
		throw new ClickhouseConfigError("Clickhouse config must be an object", config);
	}

	const cfg = config as Record<string, unknown>;

	// Проверка обязательных полей
	if (!cfg.url || typeof cfg.url !== "string") {
		throw new ClickhouseConfigError("Clickhouse config must have a valid 'url' field", config);
	}

	// Валидация URL
	try {
		new URL(cfg.url);
	} catch {
		throw new ClickhouseConfigError(`Clickhouse config has invalid URL: ${cfg.url}`, config);
	}

	if (!cfg.username || typeof cfg.username !== "string") {
		throw new ClickhouseConfigError("Clickhouse config must have a valid 'username' field", config);
	}

	if (cfg.password === undefined || typeof cfg.password !== "string") {
		throw new ClickhouseConfigError("Clickhouse config must have a valid 'password' field", config);
	}

	if (!cfg.database || typeof cfg.database !== "string") {
		throw new ClickhouseConfigError("Clickhouse config must have a valid 'database' field", config);
	}

	// Валидация опциональных полей
	if (
		cfg.request_timeout !== undefined &&
		(typeof cfg.request_timeout !== "number" || cfg.request_timeout <= 0)
	) {
		throw new ClickhouseConfigError(
			"Clickhouse config 'request_timeout' must be a positive number",
			config
		);
	}

	if (cfg.compression !== undefined) {
		if (typeof cfg.compression !== "object" || cfg.compression === null) {
			throw new ClickhouseConfigError("Clickhouse config 'compression' must be an object", config);
		}

		const compression = cfg.compression as Record<string, unknown>;
		if (compression.request !== undefined && typeof compression.request !== "boolean") {
			throw new ClickhouseConfigError(
				"Clickhouse config 'compression.request' must be a boolean",
				config
			);
		}

		if (compression.response !== undefined && typeof compression.response !== "boolean") {
			throw new ClickhouseConfigError(
				"Clickhouse config 'compression.response' must be a boolean",
				config
			);
		}
	}

	if (
		cfg.max_open_connections !== undefined &&
		(typeof cfg.max_open_connections !== "number" || cfg.max_open_connections <= 0)
	) {
		throw new ClickhouseConfigError(
			"Clickhouse config 'max_open_connections' must be a positive number",
			config
		);
	}

	if (cfg.application !== undefined && typeof cfg.application !== "string") {
		throw new ClickhouseConfigError("Clickhouse config 'application' must be a string", config);
	}

	if (
		cfg.session_timeout !== undefined &&
		(typeof cfg.session_timeout !== "number" || cfg.session_timeout <= 0)
	) {
		throw new ClickhouseConfigError(
			"Clickhouse config 'session_timeout' must be a positive number",
			config
		);
	}

	if (cfg.keep_alive !== undefined && typeof cfg.keep_alive !== "boolean") {
		throw new ClickhouseConfigError("Clickhouse config 'keep_alive' must be a boolean", config);
	}

	if (cfg.retry !== undefined) {
		if (typeof cfg.retry !== "object" || cfg.retry === null) {
			throw new ClickhouseConfigError("Clickhouse config 'retry' must be an object", config);
		}

		const retry = cfg.retry as Record<string, unknown>;
		if (
			retry.maxAttempts !== undefined &&
			(typeof retry.maxAttempts !== "number" || retry.maxAttempts <= 0)
		) {
			throw new ClickhouseConfigError(
				"Clickhouse config 'retry.maxAttempts' must be a positive number",
				config
			);
		}

		if (retry.delay !== undefined && (typeof retry.delay !== "number" || retry.delay <= 0)) {
			throw new ClickhouseConfigError(
				"Clickhouse config 'retry.delay' must be a positive number",
				config
			);
		}
	}

	if (cfg.settings !== undefined && (typeof cfg.settings !== "object" || cfg.settings === null)) {
		throw new ClickhouseConfigError("Clickhouse config 'settings' must be an object", config);
	}

	if (
		cfg.migrationsPath !== undefined &&
		(typeof cfg.migrationsPath !== "string" || !cfg.migrationsPath.trim())
	) {
		throw new ClickhouseConfigError(
			"Clickhouse config 'migrationsPath' must be a non-empty string (absolute path recommended)",
			config
		);
	}
}
