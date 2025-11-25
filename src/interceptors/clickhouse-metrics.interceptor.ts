import { LoggerService } from "@makebelieve21213-packages/logger";
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from "@nestjs/common";
import { tap } from "rxjs/operators";

import type { Observable } from "rxjs";
import type { QueryMetrics } from "src/types/query-metrics";

// Перехватчик для логирования
@Injectable()
export default class ClickhouseMetricsInterceptor implements NestInterceptor {
	private readonly metrics: QueryMetrics[] = [];
	private readonly slowQueryThreshold: number = 1000; // 1 секунда

	constructor(private readonly logger: LoggerService) {
		this.logger.setContext(ClickhouseMetricsInterceptor.name);
	}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		const startTime = Date.now();
		const request = context.switchToHttp().getRequest();
		const query = request?.body?.query || request?.query?.sql || "unknown";

		return next.handle().pipe(
			tap({
				next: () => {
					const duration = Date.now() - startTime;
					this.recordMetric(query, duration);

					if (duration > this.slowQueryThreshold) {
						this.logger.warn(`Slow query detected: ${query.substring(0, 100)}... (${duration}ms)`);
					}
				},
				error: () => {
					const duration = Date.now() - startTime;
					this.recordMetric(query, duration);
				},
			})
		);
	}

	// Добавление новой метрики
	private recordMetric(query: string, duration: number): void {
		this.metrics.push({
			query: query.substring(0, 200), // Ограничиваем длину запроса
			duration,
			timestamp: Date.now(),
		});

		// Ограничиваем размер массива метрик (храним последние 1000 запросов)
		if (this.metrics.length > 1000) {
			this.metrics.shift();
		}
	}

	// Получить метрики производительности
	getMetrics(): QueryMetrics[] {
		return [...this.metrics];
	}

	// Получить статистику по метрикам
	getStats(): {
		total: number;
		p50: number;
		p95: number;
		p99: number;
		avg: number;
		min: number;
		max: number;
	} {
		if (!this.metrics.length) {
			return {
				total: 0,
				p50: 0,
				p95: 0,
				p99: 0,
				avg: 0,
				min: 0,
				max: 0,
			};
		}

		const durations = this.metrics.map((m) => m.duration).sort((a, b) => a - b);
		const total = durations.length;
		const sum = durations.reduce((acc, d) => acc + d, 0);
		const avg = sum / total;
		const min = durations[0];
		const max = durations[total - 1];
		const p50 = durations[Math.floor(total * 0.5)];
		const p95 = durations[Math.floor(total * 0.95)];
		const p99 = durations[Math.floor(total * 0.99)];

		return {
			total,
			p50,
			p95,
			p99,
			avg,
			min,
			max,
		};
	}

	// Очистить метрики
	clearMetrics(): void {
		this.metrics.length = 0;
	}
}
