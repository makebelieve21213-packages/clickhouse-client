export interface QuotaUsage {
	quota_name: string;
	quota_key: string;
	duration: number;
	max: number;
	used: number;
	quota_interval: number;
}
