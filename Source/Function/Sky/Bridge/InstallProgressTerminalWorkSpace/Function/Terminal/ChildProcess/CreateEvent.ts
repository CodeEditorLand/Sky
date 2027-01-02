/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/ChildProcess/CreateEvent.ts: minimal event with the workbench `Event` call shape (`(callback) -> disposable`).
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/ChildProcess/CreateEvent
 */

/** Minimal event with the workbench `Event` call shape (`(callback) -> disposable`). */
const CreateEvent = <T>() => {
	const Listeners = new globalThis.Set<(Value: T) => void>();

	return {
		Event: (Callback: (Value: T) => void) => {
			Listeners.add(Callback);

			return {
				dispose: () => {
					Listeners.delete(Callback);
				},
			};
		},

		Fire: (Value: T) => {
			for (const Listener of [...Listeners]) {
				try {
					Listener(Value);
				} catch {
					/* swallow */
				}
			}
		},
	};
};

export default CreateEvent;
