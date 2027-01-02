/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/DisposeInsetPaint.ts: removes the painted view zone and disposes the inset webview.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/DisposeInsetPaint
 */

/** Removes the painted view zone and disposes the inset webview. */
export default (Record: any): void => {
	if (!Record) return;

	try {
		Record.messageListener?.dispose?.();
	} catch {
		/* listener already disposed */
	}

	try {
		Record.webview?.dispose?.();
	} catch {
		/* webview already disposed */
	}

	try {
		if (
			Record.zoneID !== undefined &&
			Record.editor &&
			typeof Record.editor.changeViewZones === "function"
		) {
			Record.editor.changeViewZones((Accessor: any) => {
				Accessor.removeZone?.(Record.zoneID);
			});
		}
	} catch {
		/* editor may already be disposed */
	}

	Record.editor = undefined;

	Record.messageListener = undefined;

	Record.painted = false;

	Record.webview = undefined;

	Record.zoneID = undefined;
};
