import { readdirSync, existsSync } from "fs";

import ClickhouseError from "src/errors/clickhouse.error";
import { getMigrationFiles, getMigrationStatusFromMigrationsTable } from "src/utils/migrations";

import type ClickhouseClientService from "src/main/clickhouse.service";

jest.mock("fs");

const mockReaddirSync = readdirSync as unknown as jest.MockedFunction<(path: string) => string[]>;
const mockExistsSync = existsSync as unknown as jest.MockedFunction<typeof existsSync>;

describe("Migrations Utils", () => {
	let mockService: jest.Mocked<ClickhouseClientService>;

	beforeEach(() => {
		jest.clearAllMocks();

		mockService = {
			exec: jest.fn().mockResolvedValue(undefined),
			query: jest.fn().mockResolvedValue([]),
		} as unknown as jest.Mocked<ClickhouseClientService>;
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

	describe("getMigrationStatusFromMigrationsTable", () => {
		it("должен возвращать пустой applied если таблица _migrations не существует", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql"]);
			mockService.query.mockRejectedValue(new Error("Table doesn't exist"));

			const status = await getMigrationStatusFromMigrationsTable(mockService, "/migrations");

			expect(status).toEqual({
				applied: [],
				pending: ["1_create_table.sql"],
				total: 1,
			});
		});

		it("должен возвращать статус миграций из таблицы _migrations", async () => {
			mockExistsSync.mockReturnValue(true);
			mockReaddirSync.mockReturnValue(["1_create_table.sql", "2_add_index.sql", "3_update_data.sql"]);
			mockService.query.mockResolvedValue([{ migration_name: "1_create_table.sql" }]);

			const status = await getMigrationStatusFromMigrationsTable(mockService, "/migrations");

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

			const status = await getMigrationStatusFromMigrationsTable(mockService, "/migrations");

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
				{ migration_name: "1_create_table.sql" },
				{ migration_name: "2_add_index.sql" },
			]);

			const status = await getMigrationStatusFromMigrationsTable(mockService, "/migrations");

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
				{ migration_name: "1_create_table.sql" },
				{ migration_name: "3_update_data.sql" },
			]);

			const status = await getMigrationStatusFromMigrationsTable(mockService, "/migrations");

			expect(status.applied).toEqual(["1_create_table.sql", "3_update_data.sql"]);
			expect(status.pending).toEqual(["2_add_index.sql"]);
		});
	});
});
