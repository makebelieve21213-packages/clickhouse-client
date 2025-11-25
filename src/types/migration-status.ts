// Статус миграций
export interface MigrationStatus {
	applied: string[];
	pending: string[];
	total: number;
}
