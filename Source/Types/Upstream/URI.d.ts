/**
 * Authored declarations for the upstream `vs/base/common/uri.js` runtime module
 * consumed by Sky. Rest compiles the upstream JavaScript without declarations.
 */

export interface URIComponents {

	scheme: string;

	authority?: string;

	path?: string;

	query?: string;

	fragment?: string;
}

export declare class URI {

	readonly scheme: string;

	readonly authority: string;

	readonly path: string;

	readonly query: string;

	readonly fragment: string;

	static parse(value: string, strict?: boolean): URI;

	static file(path: string): URI;

	static from(components: URIComponents): URI;

	static revive(value: unknown): URI | undefined;

	toString(skipEncoding?: boolean): string;

	toJSON(): Required<URIComponents>;

	with(change: Partial<URIComponents>): URI;
}
