// Метрики производительности запросов
export interface QueryMetrics {
	query: string;
	duration: number;
	timestamp: number;
}
