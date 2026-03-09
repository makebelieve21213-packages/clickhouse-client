import { readdirSync, existsSync } from "fs";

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

// Статус миграций из таблицы _migrations (формат clickhouse-migrations)
export async function getMigrationStatusFromMigrationsTable(
	service: ClickhouseClientService,
	migrationsPath: string
): Promise<MigrationStatus> {
	const allMigrations = getMigrationFiles(migrationsPath);
	let appliedNames: string[] = [];

	try {
		const applied = await service.query<{ migration_name: string }>(
			"SELECT migration_name FROM _migrations ORDER BY version"
		);
		appliedNames = applied.map((m) => m.migration_name);
	} catch {
		// Таблица _migrations ещё не создана (миграции не запускались)
	}

	const pending = allMigrations.filter((m) => !appliedNames.includes(m));

	return {
		applied: appliedNames,
		pending,
		total: allMigrations.length,
	};
}
