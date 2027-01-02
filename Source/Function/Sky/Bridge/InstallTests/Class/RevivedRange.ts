/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Class/RevivedRange.ts: minimal `IRange` implementation used when the workbench `Range` class is unavailable
 *
 * @module Bridge/InstallTests/Class/RevivedRange
 */

/**
 * Minimal `IRange` implementation for revived test items, used only when
 * `__CEL_SERVICES__.Range` is unavailable (test decorations call
 * `getStartPosition`/`isEmpty` on `item.range` directly).
 */
class RevivedRange {
	constructor(
		public startLineNumber: number,

		public startColumn: number,

		public endLineNumber: number,

		public endColumn: number,
	) {}

	toJSON(): any {
		return {
			endColumn: this.endColumn,

			endLineNumber: this.endLineNumber,

			startColumn: this.startColumn,

			startLineNumber: this.startLineNumber,
		};
	}

	getStartPosition(): { lineNumber: number; column: number } {
		return { column: this.startColumn, lineNumber: this.startLineNumber };
	}

	getEndPosition(): { lineNumber: number; column: number } {
		return { column: this.endColumn, lineNumber: this.endLineNumber };
	}

	isEmpty(): boolean {
		return (
			this.startLineNumber === this.endLineNumber &&
			this.startColumn === this.endColumn
		);
	}

	setStartPosition(Line: number, Column: number): RevivedRange {
		return new RevivedRange(
			Line,

			Column,

			this.endLineNumber,

			this.endColumn,
		);
	}

	setEndPosition(Line: number, Column: number): RevivedRange {
		return new RevivedRange(
			this.startLineNumber,

			this.startColumn,

			Line,

			Column,
		);
	}
}

export default RevivedRange;
