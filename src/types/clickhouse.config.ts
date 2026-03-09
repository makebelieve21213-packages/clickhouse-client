// Конфигурация Clickhouse
export interface ClickhouseConfig {
	url: string;
	username: string;
	password: string;
	database: string;
	request_timeout?: number;
	compression?: {
		request?: boolean;
		response?: boolean;
	};
	max_open_connections?: number;
	application?: string;
	session_timeout?: number;
	keep_alive?: boolean;
	settingsProfile?: string;
	retry?: {
		maxAttempts?: number;
		delay?: number;
	};
	settings?: Record<string, unknown>;
	migrationsPath?: string;
}
