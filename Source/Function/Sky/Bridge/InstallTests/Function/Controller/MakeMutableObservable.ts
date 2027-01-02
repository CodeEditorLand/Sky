/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Controller/MakeMutableObservable.ts: creates a minimal observable with `get`/`read` and subscriber notification on `set`
 *
 * @module Bridge/InstallTests/Function/Controller/MakeMutableObservable
 */

/**
 * Minimal observable shape the Testing panel reads with `.get()` / `.read()`.
 * `set` notifies subscribers so controller label/capability updates from
 * `$updateController` reach the workbench without re-registering.
 */
const MakeMutableObservable = <T>(Initial: T) => {
	let Current = Initial;

	const Listeners = new Set<(Value: T) => void>();

	return {
		get: () => Current,

		onDidChange: (Listener: (Value: T) => void) => {
			Listeners.add(Listener);

			return {
				dispose: () => {
					Listeners.delete(Listener);
				},
			};
		},

		read: () => Current,

		set: (Next: T) => {
			if (Object.is(Next, Current)) return;

			Current = Next;

			for (const Listener of [...Listeners]) {
				try {
					Listener(Next);
				} catch {
					/* one listener must not block the update */
				}
			}
		},
	};
};

export default MakeMutableObservable;
