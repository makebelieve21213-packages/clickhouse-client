// Метрики производительности запросов
export interface QueryMetrics {
	query: string;
	duration: number;
	timestamp: number;
}

// Статистика по метрикам производительности
export interface QueryMetricsStats {
	total: number;
	p50: number;
	p95: number;
	p99: number;
	avg: number;
	min: number;
	max: number;
}
