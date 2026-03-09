export interface DictionaryConfigSource {
	type: string;
	[key: string]: unknown;
}

export interface DictionaryConfigLayout {
	type: string;
	[key: string]: unknown;
}

export interface DictionaryConfigLifetime {
	min: number;
	max: number;
}

export interface DictionaryConfigAttribute {
	name: string;
	type: string;
	default_value?: unknown;
}

export interface DictionaryConfigStructure {
	key: {
		name: string;
		type: string;
	};
	attributes: DictionaryConfigAttribute[];
}

export interface DictionaryConfig {
	source: DictionaryConfigSource;
	layout: DictionaryConfigLayout;
	lifetime?: DictionaryConfigLifetime;
	structure: DictionaryConfigStructure;
}
