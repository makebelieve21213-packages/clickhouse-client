import { readdirSync, readFileSync, existsSync } from "fs";
import { join } from "path";

import ClickhouseError from "src/errors/clickhouse.error";
import { getMigrationFiles, getMigrationStatus, applyMigrations } from "src/utils/migrations";

import type ClickhouseClientService from "src/main/clickhouse.service";

// Мокаем fs модуль
jest.mock("fs");
jest.mock("path");

const mockReaddirSync = readdirSync as unknown as jest.MockedFunction<(path: string) => string[]>;
const mockReadFileSync = readFileSync as jest.MockedFunction<typeof readFileSync>;
const mockExistsSync = existsSync as jest.MockedFunction<typeof existsSync>;
const mockJoin = join as jest.MockedFunction<typeof join>;

describe("Migrations Utils", () => {
	let mockService: jest.Mocked<ClickhouseClientService>;

	beforeEach(() => {
		jest.clearAllMocks();

		mockService = {
			exec: jest.fn().mockResolvedValue(undefined),
			query: jest.fn().mockResolvedValue([]),
		} as unknown as jest.Mocked<ClickhouseClientService>;

		mockJoin.mockImplementation((...paths) => paths.join("/"));
	});

	describe("getMigrationFiles", () => {
		it("должен возвращать список SQL файлов из директории", () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue([
				"1_create_table.sql",
				"2_add_index.sql",
				"3_update_data.sql",
				"readme.txt",
			]);

			const files = getMigrationFiles("/migrations");

			expect(files).toEqual(["1_create_table.sql", "2_add_index.sql", "3_update_data.sql"]);
			expect(mockExistsSync).toHaveBeenCalledWith("/migrations");
			expect(mockReaddirSync).toHaveBeenCalledWith("/migrations");
		});

		it("должен сортировать файлы по имени", () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["3_update_data.sql", "1_create_table.sql", "2_add_index.sql"]);

			const files = getMigrationFiles("/migrations");

			expect(files).toEqual(["1_create_table.sql", "2_add_index.sql", "3_update_data.sql"]);
		});

		it("должен фильтровать только SQL файлы", () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue([
				"1_create_table.sql",
				"readme.txt",
				"2_add_index.sql",
				"config.json",
				"3_update_data.sql",
			]);

			const files = getMigrationFiles("/migrations");

			expect(files).toEqual(["1_create_table.sql", "2_add_index.sql", "3_update_data.sql"]);
		});

		it("должен выбрасывать ошибку если директория не существует", () => {
			mockExistsSync.mockReturnValue(false);

			expect(() => getMigrationFiles("/nonexistent")).toThrow(ClickhouseError);
			expect(() => getMigrationFiles("/nonexistent")).toThrow("Migrations directory does not exist");
		});

		it("должен возвращать пустой массив если нет SQL файлов", () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["readme.txt", "config.json"]);

			const files = getMigrationFiles("/migrations");

			expect(files).toEqual([]);
		});
	});

	describe("getMigrationStatus", () => {
		it("должен создавать таблицу миграций если её нет", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql"]);
			mockService.query.mockResolvedValue([]);

			await getMigrationStatus(mockService, "/migrations");

			expect(mockService.exec).toHaveBeenCalledWith(
				expect.stringContaining("CREATE TABLE IF NOT EXISTS _clickhouse_migrations")
			);
		});

		it("должен возвращать статус миграций", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql", "2_add_index.sql", "3_update_data.sql"]);
			mockService.query.mockResolvedValue([{ name: "1_create_table.sql" }]);

			const status = await getMigrationStatus(mockService, "/migrations");

			expect(status).toEqual({
				applied: ["1_create_table.sql"],
				pending: ["2_add_index.sql", "3_update_data.sql"],
				total: 3,
			});
		});

		it("должен возвращать все миграции как pending если ничего не применено", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql", "2_add_index.sql"]);
			mockService.query.mockResolvedValue([]);

			const status = await getMigrationStatus(mockService, "/migrations");

			expect(status).toEqual({
				applied: [],
				pending: ["1_create_table.sql", "2_add_index.sql"],
				total: 2,
			});
		});

		it("должен возвращать пустой pending если все миграции применены", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql", "2_add_index.sql"]);
			mockService.query.mockResolvedValue([
				{ name: "1_create_table.sql" },
				{ name: "2_add_index.sql" },
			]);

			const status = await getMigrationStatus(mockService, "/migrations");

			expect(status).toEqual({
				applied: ["1_create_table.sql", "2_add_index.sql"],
				pending: [],
				total: 2,
			});
		});

		it("должен правильно обрабатывать порядок миграций", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql", "2_add_index.sql", "3_update_data.sql"]);
			mockService.query.mockResolvedValue([
				{ name: "1_create_table.sql" },
				{ name: "3_update_data.sql" },
			]);

			const status = await getMigrationStatus(mockService, "/migrations");

			expect(status.applied).toEqual(["1_create_table.sql", "3_update_data.sql"]);
			expect(status.pending).toEqual(["2_add_index.sql"]);
		});
	});

	describe("applyMigrations", () => {
		it("должен применять все pending миграции", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql", "2_add_index.sql"]);
			mockService.query.mockResolvedValue([]);
			mockReadFileSync
				.mockReturnValueOnce("CREATE TABLE test (id Int32)")
				.mockReturnValueOnce("CREATE INDEX idx_test ON test (id)");

			await applyMigrations(mockService, "/migrations");

			// 1 вызов для создания таблицы миграций + 2 миграции + 2 INSERT записи = 5 вызовов
			expect(mockService.exec).toHaveBeenCalledTimes(5);
			expect(mockService.exec).toHaveBeenNthCalledWith(2, "CREATE TABLE test (id Int32)");
			expect(mockService.exec).toHaveBeenNthCalledWith(
				3,
				expect.stringContaining("INSERT INTO _clickhouse_migrations")
			);
			expect(mockService.exec).toHaveBeenNthCalledWith(4, "CREATE INDEX idx_test ON test (id)");
		});

		it("должен не применять миграции если все уже применены", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql"]);
			mockService.query.mockResolvedValue([{ name: "1_create_table.sql" }]);

			await applyMigrations(mockService, "/migrations");

			expect(mockReadFileSync).not.toHaveBeenCalled();
			expect(mockService.exec).toHaveBeenCalledTimes(1); // Только создание таблицы
		});

		it("должен экранировать одинарные кавычки в имени файла", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["test'file.sql"]);
			mockService.query.mockResolvedValue([]);
			mockReadFileSync.mockReturnValue("SELECT 1");

			await applyMigrations(mockService, "/migrations");

			expect(mockService.exec).toHaveBeenCalledWith(expect.stringContaining("test''file.sql"));
		});

		it("должен выбрасывать ошибку если миграция не удалась", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql"]);
			mockService.query.mockResolvedValue([]);
			mockReadFileSync.mockReturnValue("INVALID SQL");
			// Первый вызов в getMigrationStatus - создание таблицы миграций (успешный)
			// Второй вызов в applyMigrations - применение миграции (ошибка)
			mockService.exec
				.mockResolvedValueOnce(undefined) // создание таблицы в getMigrationStatus
				.mockRejectedValueOnce(new Error("SQL syntax error")); // применение миграции в applyMigrations

			const promise = applyMigrations(mockService, "/migrations");

			await expect(promise).rejects.toThrow(ClickhouseError);
			await expect(promise).rejects.toThrow("Failed to apply migration");
		});

		it("должен применять миграции в правильном порядке", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql", "2_add_index.sql", "3_update_data.sql"]);
			mockService.query.mockResolvedValue([]);
			mockReadFileSync
				.mockReturnValueOnce("CREATE TABLE test")
				.mockReturnValueOnce("CREATE INDEX idx")
				.mockReturnValueOnce("UPDATE test SET col = 1");

			await applyMigrations(mockService, "/migrations");

			// Первый вызов - создание таблицы миграций
			expect(mockService.exec).toHaveBeenNthCalledWith(2, "CREATE TABLE test");
			expect(mockService.exec).toHaveBeenNthCalledWith(4, "CREATE INDEX idx");
			expect(mockService.exec).toHaveBeenNthCalledWith(6, "UPDATE test SET col = 1");
		});

		it("должен записывать миграцию в таблицу после успешного применения", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql"]);
			mockService.query.mockResolvedValue([]);
			mockReadFileSync.mockReturnValue("CREATE TABLE test");

			await applyMigrations(mockService, "/migrations");

			expect(mockService.exec).toHaveBeenCalledWith(
				expect.stringContaining("INSERT INTO _clickhouse_migrations")
			);
			expect(mockService.exec).toHaveBeenCalledWith(expect.stringContaining("1_create_table.sql"));
		});

		it("должен использовать правильный путь к файлу миграции", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql"]);
			mockService.query.mockResolvedValue([]);
			mockReadFileSync.mockReturnValue("CREATE TABLE test");
			mockJoin.mockReturnValue("/migrations/1_create_table.sql");

			await applyMigrations(mockService, "/migrations");

			expect(mockJoin).toHaveBeenCalledWith("/migrations", "1_create_table.sql");
			expect(mockReadFileSync).toHaveBeenCalledWith("/migrations/1_create_table.sql", "utf-8");
		});

		it("должен обрабатывать ошибку когда error не является Error", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql"]);
			mockService.query.mockResolvedValue([]);
			mockReadFileSync.mockReturnValue("CREATE TABLE test (id Int32)");
			// Первый вызов для создания таблицы миграций успешен, второй для миграции выбрасывает ошибку
			mockService.exec.mockResolvedValueOnce(undefined).mockRejectedValueOnce("String error");

			await expect(applyMigrations(mockService, "/migrations")).rejects.toThrow(
				"Failed to apply migration 1_create_table.sql: String error"
			);
		});
	});
});
