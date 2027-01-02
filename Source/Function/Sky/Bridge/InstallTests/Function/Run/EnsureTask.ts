/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Run/EnsureTask.ts: ensures the live result has a task entry for a task id before an update
 *
 * @module Bridge/InstallTests/Function/Run/EnsureTask
 */

/** Ensure the live result has a task entry for `TaskID` before an update. */
const EnsureTask = (
	Result: any,

	TaskID: string,

	ControllerID: string,
): void => {
	if (!Result || !TaskID || typeof Result.addTask !== "function") return;

	if (
		(Array.isArray(Result.tasks) ? Result.tasks : []).some(
			(Task: any) => String(Task?.id) === TaskID,
		)
	)
		return;

	try {
		Result.addTask({
			ctrlId: ControllerID,

			id: TaskID,

			name: TaskID,

			running: true,
		});
	} catch {
		/* task add failed - the update is dropped below */
	}
};

export default EnsureTask;
