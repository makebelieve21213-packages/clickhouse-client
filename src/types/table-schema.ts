export interface TableSchemaColumn {
	name: string;
	type: string;
	default_kind: string;
	default_expression: string;
	comment: string;
	codec_expression: string;
	ttl_expression: string;
}
