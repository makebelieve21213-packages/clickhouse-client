import { of, throwError, timer } from "rxjs";
import { map, delay } from "rxjs/operators";
import ClickhouseMetricsInterceptor from "src/interceptors/clickhouse-metrics.interceptor";

import type { LoggerService } from "@makebelieve21213-packages/logger";
import type { ExecutionContext, CallHandler } from "@nestjs/common";

describe("ClickhouseMetricsInterceptor", () => {
	let interceptor: ClickhouseMetricsInterceptor;
	let mockLogger: jest.Mocked<LoggerService>;
	let mockExecutionContext: jest.Mocked<ExecutionContext>;
	let mockCallHandler: jest.Mocked<CallHandler>;

	beforeEach(() => {
		mockLogger = {
			setContext: jest.fn(),
			log: jest.fn(),
			info: jest.fn(),
			warn: jest.fn(),
			error: jest.fn(),
		} as unknown as jest.Mocked<LoggerService>;

		interceptor = new ClickhouseMetricsInterceptor(mockLogger);

		mockExecutionContext = {
			switchToHttp: jest.fn().mockReturnValue({
				getRequest: jest.fn().mockReturnValue({
					body: { query: "SELECT * FROM test" },
				}),
			}),
		} as unknown as jest.Mocked<ExecutionContext>;

		mockCallHandler = {
			handle: jest.fn().mockReturnValue(of({ data: [] })),
		} as unknown as jest.Mocked<CallHandler>;
	});

	describe("Конструктор", () => {
		it("должен устанавливать контекст логгера", () => {
			expect(mockLogger.setContext).toHaveBeenCalledWith("ClickhouseMetricsInterceptor");
		});

		it("должен инициализировать пустой массив метрик", () => {
			expect(interceptor.getMetrics()).toEqual([]);
		});
	});

	describe("intercept", () => {
		it("должен обрабатывать успешный запрос", (done) => {
			const result = interceptor.intercept(mockExecutionContext, mockCallHandler);

			result.subscribe({
				next: (value) => {
					expect(value).toEqual({ data: [] });
					expect(mockCallHandler.handle).toHaveBeenCalled();
					done();
				},
			});
		});

		it("должен записывать метрику при успешном запросе", (done) => {
			jest.useFakeTimers();
			const startTime = Date.now();
			jest.setSystemTime(startTime);

			const result = interceptor.intercept(mockExecutionContext, mockCallHandler);

			result.subscribe({
				next: () => {
					jest.advanceTimersByTime(100);
					jest.useRealTimers();

					const metrics = interceptor.getMetrics();
					expect(metrics).toHaveLength(1);
					expect(metrics[0].query).toBe("SELECT * FROM test");
					expect(metrics[0].duration).toBeGreaterThanOrEqual(0);
					expect(metrics[0].timestamp).toBeGreaterThanOrEqual(startTime);
					done();
				},
			});
		});

		it("должен записывать метрику при ошибке", (done) => {
			const error = new Error("Query failed");
			mockCallHandler.handle = jest.fn().mockReturnValue(throwError(() => error));

			jest.useFakeTimers();
			const startTime = Date.now();
			jest.setSystemTime(startTime);

			const result = interceptor.intercept(mockExecutionContext, mockCallHandler);

			result.subscribe({
				error: () => {
					jest.advanceTimersByTime(50);
					jest.useRealTimers();

					const metrics = interceptor.getMetrics();
					expect(metrics).toHaveLength(1);
					expect(metrics[0].query).toBe("SELECT * FROM test");
					done();
				},
			});
		});

		it("должен логировать предупреждение для медленных запросов", async () => {
			// Используем реальные таймеры, так как interceptor использует Date.now()
			const slowHandler = {
				handle: jest.fn().mockReturnValue(timer(1500).pipe(map(() => ({ data: [] })))),
			} as unknown as CallHandler;

			const result = interceptor.intercept(mockExecutionContext, slowHandler);

			await result.toPromise();

			expect(mockLogger.warn).toHaveBeenCalledWith(expect.stringContaining("Slow query detected"));
		}, 10000);

		it("должен использовать query из query параметра если body.query отсутствует", (done) => {
			mockExecutionContext.switchToHttp = jest.fn().mockReturnValue({
				getRequest: jest.fn().mockReturnValue({
					query: { sql: "SELECT * FROM users" },
				}),
			});

			const result = interceptor.intercept(mockExecutionContext, mockCallHandler);

			result.subscribe({
				next: () => {
					const metrics = interceptor.getMetrics();
					expect(metrics[0].query).toBe("SELECT * FROM users");
					done();
				},
			});
		});

		it("должен использовать 'unknown' если запрос не найден", (done) => {
			mockExecutionContext.switchToHttp = jest.fn().mockReturnValue({
				getRequest: jest.fn().mockReturnValue({}),
			});

			const result = interceptor.intercept(mockExecutionContext, mockCallHandler);

			result.subscribe({
				next: () => {
					const metrics = interceptor.getMetrics();
					expect(metrics[0].query).toBe("unknown");
					done();
				},
			});
		});

		it("должен ограничивать длину запроса до 200 символов", (done) => {
			const longQuery = "SELECT * FROM test WHERE ".repeat(20);
			mockExecutionContext.switchToHttp = jest.fn().mockReturnValue({
				getRequest: jest.fn().mockReturnValue({
					body: { query: longQuery },
				}),
			});

			const result = interceptor.intercept(mockExecutionContext, mockCallHandler);

			result.subscribe({
				next: () => {
					const metrics = interceptor.getMetrics();
					expect(metrics[0].query.length).toBeLessThanOrEqual(200);
					done();
				},
			});
		});
	});

	describe("getMetrics", () => {
		it("должен возвращать копию массива метрик", () => {
			interceptor.intercept(mockExecutionContext, mockCallHandler);

			const metrics1 = interceptor.getMetrics();
			const metrics2 = interceptor.getMetrics();

			expect(metrics1).not.toBe(metrics2);
			expect(metrics1).toEqual(metrics2);
		});

		it("должен ограничивать размер массива до 1000 элементов", async () => {
			jest.useFakeTimers();

			for (let i = 0; i < 1500; i++) {
				mockCallHandler.handle = jest.fn().mockReturnValue(of({ data: [] }));
				const result = interceptor.intercept(mockExecutionContext, mockCallHandler);
				await result.toPromise();
				jest.advanceTimersByTime(1);
			}

			jest.useRealTimers();

			const metrics = interceptor.getMetrics();
			expect(metrics.length).toBeLessThanOrEqual(1000);
		});
	});

	describe("getStats", () => {
		it("должен возвращать нулевые значения для пустого массива метрик", () => {
			const stats = interceptor.getStats();

			expect(stats).toEqual({
				total: 0,
				p50: 0,
				p95: 0,
				p99: 0,
				avg: 0,
				min: 0,
				max: 0,
			});
		});

		it("должен вычислять статистику для метрик", async () => {
			// Используем реальные таймеры для измерения времени
			const durations = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
			for (const duration of durations) {
				const handler = {
					handle: jest.fn().mockReturnValue(timer(duration).pipe(map(() => ({ data: [] })))),
				} as unknown as CallHandler;

				const result = interceptor.intercept(mockExecutionContext, handler);
				await result.toPromise();
			}

			const stats = interceptor.getStats();

			expect(stats.total).toBe(10);
			expect(stats.avg).toBeGreaterThan(0);
			expect(stats.min).toBeGreaterThan(0);
			expect(stats.max).toBeGreaterThan(0);
			expect(stats.p50).toBeGreaterThan(0);
			expect(stats.p95).toBeGreaterThan(0);
			expect(stats.p99).toBeGreaterThan(0);
		}, 10000);

		it("должен правильно вычислять перцентили", async () => {
			jest.useFakeTimers();
			const startTime = Date.now();
			jest.setSystemTime(startTime);

			// Создаем 100 метрик с разными длительностями
			for (let i = 1; i <= 100; i++) {
				const handler = {
					handle: jest.fn().mockReturnValue(of({ data: [] }).pipe(delay(i * 10))),
				} as unknown as CallHandler;

				const result = interceptor.intercept(mockExecutionContext, handler);

				const promise = result.toPromise();
				jest.advanceTimersByTime(i * 10);
				await promise;
			}

			jest.useRealTimers();

			const stats = interceptor.getStats();

			expect(stats.total).toBe(100);
			expect(stats.p50).toBeGreaterThan(0);
			expect(stats.p95).toBeGreaterThan(0);
			expect(stats.p99).toBeGreaterThan(0);
		});
	});

	describe("clearMetrics", () => {
		it("должен очищать все метрики", async () => {
			jest.useFakeTimers();

			const result = interceptor.intercept(mockExecutionContext, mockCallHandler);
			await result.toPromise();
			jest.advanceTimersByTime(100);
			jest.useRealTimers();

			expect(interceptor.getMetrics().length).toBeGreaterThan(0);

			interceptor.clearMetrics();

			expect(interceptor.getMetrics()).toEqual([]);
		});
	});
});
