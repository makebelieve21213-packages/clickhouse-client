import { readdirSync, readFileSync, existsSync } from "fs";
import { join } from "path";

import ClickhouseError from "src/errors/clickhouse.error";

import type ClickhouseClientService from "src/main/clickhouse.service";
import type { MigrationStatus } from "src/types/migration-status";

// Получить список файлов миграций из директории
export function getMigrationFiles(migrationsPath: string): string[] {
	if (!existsSync(migrationsPath)) {
		throw new ClickhouseError(`Migrations directory does not exist: ${migrationsPath}`);
	}

	const files = readdirSync(migrationsPath)
		.filter((file) => file.endsWith(".sql"))
		.sort();

	return files;
}

// Получить статус миграций
export async function getMigrationStatus(
	service: ClickhouseClientService,
	migrationsPath: string
): Promise<MigrationStatus> {
	// Создаем таблицу для отслеживания миграций в текущей базе данных, если её нет
	await service.exec(`
        CREATE TABLE IF NOT EXISTS _clickhouse_migrations (
            name String,
            applied_at DateTime DEFAULT now()
        ) ENGINE = MergeTree()
        ORDER BY name
    `);

	const allMigrations = getMigrationFiles(migrationsPath);
	const appliedMigrations = await service.query<{ name: string }>(
		"SELECT name FROM _clickhouse_migrations ORDER BY name"
	);

	const appliedNames = appliedMigrations.map((m) => m.name);
	const pending = allMigrations.filter((m) => !appliedNames.includes(m));

	return {
		applied: appliedNames,
		pending,
		total: allMigrations.length,
	};
}

// Применить миграции
export async function applyMigrations(
	service: ClickhouseClientService,
	migrationsPath: string
): Promise<void> {
	const status = await getMigrationStatus(service, migrationsPath);

	for (const migrationFile of status.pending) {
		const migrationPath = join(migrationsPath, migrationFile);
		const sql = readFileSync(migrationPath, "utf-8");

		try {
			await service.exec(sql);
			// Экранируем имя файла для безопасности
			const escapedName = migrationFile.replace(/'/g, "''");
			await service.exec(`INSERT INTO _clickhouse_migrations (name) VALUES ('${escapedName}')`);
		} catch (error) {
			throw new ClickhouseError(
				`Failed to apply migration ${migrationFile}: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
}
