// ============================================================================
// Tauri Integration
// ============================================================================

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

/**
 * @module SharedProcessProxy
 *
 * @description
 * Polyfill for Electron's shared process.
 * The shared process in VSCode handles:
 * - Remote extension host requests
 * - Search service
 * - Debug service
 * - Other background services
 *
 * In Tauri, these services are routed to Cocoon via gRPC.
 *
 * @service_map
 * - IExtensionHostService → Cocoon extension host via gRPC
 * - ISearchService → Cocoon search service via gRPC
 * - IDebugService → Cocoon debug service via gRPC
 * - IStorageService → Mountain storage service
 * - IUpdateService → Mountain update service
 *
 * @phase 6 of Approach A3 implementation
 */

// ============================================================================
// Types
// ============================================================================

declare global {
	interface Window {
		__SHARED_PROCESS_PROXY_INSTALLED__?: boolean;

		__SHARED_PROCESS__?: Record<string, unknown>;
	}
}

/**
 * Shared process service type
 */
type SharedProcessService =
	| "extension-host"
	| "search"
	| "debug"
	| "storage"
	| "update"
	| "telemetry"
	| "remote-ssh"
	| "remote-tunnel"
	| "webview"
	| "terminal"
	| "sharedProcess";

/**
 * Shared process message
 */
interface SharedProcessMessage {
	service: SharedProcessService;

	method: string;

	args?: unknown[];

	correlationId?: string;
}

/**
 * Shared process response
 */
interface SharedProcessResponse {
	success: boolean;

	data?: unknown;

	error?: string;

	correlationId?: string;
}

/**
 * Service proxy interface
 */
interface ServiceProxy {
	service: SharedProcessService;

	ready: boolean;

	healthCheck(): Promise<boolean>;

	invoke(method: string, ...args: unknown[]): Promise<unknown>;

	on(event: string, handler: (...args: unknown[]) => void): void;

	once(event: string, handler: (...args: unknown[]) => void): void;

	removeListener(event: string, handler: (...args: unknown[]) => void): void;

	removeAllListeners(event?: string): void;
}

/**
 * Invoke Tauri command with proper error handling
 */
async function invokeTauri<T>(
	command: string,

	args: unknown = {},
): Promise<T> {
	try {
		// Tauri 2.x: core.invoke, Tauri 1.x: invoke
		const Invoke =
			window.__TAURI__?.core?.invoke ??
			window.__TAURI__?.invoke ??
			window.TAURI?.invoke;

		if (typeof Invoke === "function") {
			// Colon-prefixed methods (e.g. `file:write`,
			// `shared_process:invoke`) are not registered as direct Tauri
			// commands - Rust function names can't contain colons. They
			// dispatch through Mountain's single `MountainIPCInvoke`
			// command, which unwraps `params` back into the positional
			// `Vec<Value>` the internal handlers consume. Route
			// transparently so this polyfill behaves like the rest of
			// Wind/Sky/Output.
			if (command.includes(":")) {
				return (await Invoke("MountainIPCInvoke", {
					method: command,
					params: args,
				})) as T;
			}

			return (await Invoke(
				command,

				args as Record<string, unknown>,
			)) as T;
		}

		throw new Error(`Tauri invoke not available for command: ${command}`);
	} catch (error: unknown) {
		throw error;
	}
}

/**
 * Listen for Tauri events
 */
function listenToTauri(
	event: string,

	handler: (payload: unknown) => void,
): () => void {
	if (typeof window.__TAURI__?.event?.listen === "function") {
		const unlistenPromise = window.__TAURI__.event
			.listen(event, ({ payload }: { payload: unknown }) => {
				handler(payload);
			})
			.catch(() => {
				// Silently ignore: event.listen may be blocked by Tauri capability
				// for http://localhost:* URLs during development
			});

		return () => {
			unlistenPromise.then((unlisten) => {
				if (typeof unlisten === "function") unlisten();
			});
		};
	}

	if (typeof window.TAURI?.event?.listen === "function") {
		const unlistenPromise = window.TAURI.event
			.listen(event, ({ payload }: { payload: unknown }) => {
				handler(payload);
			})
			.catch(() => {});

		return () => {
			unlistenPromise.then((unlisten) => {
				if (typeof unlisten === "function") unlisten();
			});
		};
	}

	return () => {};
}

// ============================================================================
// Service Proxy Implementation
// ============================================================================

/**
 * Create a service proxy for a specific shared process service
 */
function createServiceProxy(service: SharedProcessService): ServiceProxy {
	const listeners: Map<string, Set<(...args: unknown[]) => void>> = new Map();

	const pendingRequests: Map<
		string,
		{ resolve: (value: unknown) => void; reject: (error: Error) => void }
	> = new Map();

	let isReady = false;

	// Listen for responses on this service
	const unlistenResponse = listenToTauri(
		`shared_process:response:${service}`,

		(payload: unknown) => {
			const response = payload as SharedProcessResponse;

			if (
				response.correlationId &&
				pendingRequests.has(response.correlationId)
			) {
				const pending = pendingRequests.get(response.correlationId)!;

				if (response.success) {
					pending.resolve(response.data);
				} else {
					pending.reject(
						new Error(response.error ?? "Unknown error"),
					);
				}

				pendingRequests.delete(response.correlationId);
			}
		},
	);

	void unlistenResponse;

	// Listen for events from this service
	const unlistenEvent = listenToTauri(
		`shared_process:event:${service}`,

		(payload: unknown) => {
			const event = payload as { event: string; args: unknown[] };

			emitEvent(event.event, ...event.args);
		},
	);

	void unlistenEvent;

	/**
	 * Emit event to all listeners
	 */
	function emitEvent(event: string, ...args: unknown[]): void {
		const eventListeners = listeners.get(event);

		if (eventListeners) {
			eventListeners.forEach((listener) => {
				try {
					listener(...args);
				} catch (error) {}
			});
		}
	}

	/**
	 * Generate correlation ID for request-response pattern
	 */
	function generateCorrelationID(): string {
		return `${service}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
	}

	return {
		service,

		get ready() {
			return isReady;
		},

		set ready(value: boolean) {
			isReady = value;
		},

		/**
		 * Health check for the service.
		 *
		 * Invokes Mountain's per-service Tauri command. Names are
		 * snake_case per Rust function-name convention, matching the
		 * handlers registered at:
		 *   - `Mountain/Binary/IPC/HealthCommand/cocoon_extension_host_health.rs`
		 *   - `Mountain/Binary/IPC/HealthCommand/cocoon_search_service_health.rs`
		 *   - `Mountain/Binary/IPC/HealthCommand/cocoon_debug_service_health.rs`
		 *   - `Mountain/Binary/IPC/HealthCommand/shared_process_service_health.rs`
		 *
		 * (Previous PascalCase names produced "Command not found"
		 * because Tauri 2 takes the literal Rust function name and
		 * does not auto-camel.)
		 */
		async healthCheck(): Promise<boolean> {
			try {
				if (service === "extension-host") {
					return await invokeTauri<boolean>(
						"cocoon_extension_host_health",

						{},
					);
				} else if (service === "search") {
					return await invokeTauri<boolean>(
						"cocoon_search_service_health",

						{},
					);
				} else if (service === "debug") {
					return await invokeTauri<boolean>(
						"cocoon_debug_service_health",

						{},
					);
				} else {
					return await invokeTauri<boolean>(
						"shared_process_service_health",

						{ service },
					);
				}
			} catch {
				return false;
			}
		},

		/**
		 * Invoke a method on the service
		 */
		async invoke(method: string, ...args: unknown[]): Promise<unknown> {
			const correlationId = generateCorrelationID();

			const request: SharedProcessMessage = {
				service,

				method,

				args,

				correlationId,
			};

			// Create promise for response
			return new Promise((resolve, reject) => {
				pendingRequests.set(correlationId, { resolve, reject });

				// Send request to Tauri
				invokeTauri(
					"shared_process:invoke",

					request as unknown as Record<string, unknown>,
				).catch((error) => {
					pendingRequests.delete(correlationId);

					reject(error);
				});
			});
		},

		/**
		 * Register event listener
		 */
		on(event: string, handler: (...args: unknown[]) => void): void {
			if (!listeners.has(event)) {
				listeners.set(event, new Set());
			}

			listeners.get(event)!.add(handler);
		},

		/**
		 * Register one-time event listener
		 */
		once(event: string, handler: (...args: unknown[]) => void): void {
			const wrappedHandler: (...args: unknown[]) => void = (...args) => {
				handler(...args);

				this.removeListener(event, wrappedHandler);
			};

			this.on(event, wrappedHandler);
		},

		/**
		 * Remove event listener
		 */
		removeListener(
			event: string,

			handler: (...args: unknown[]) => void,
		): void {
			const eventListeners = listeners.get(event);

			if (eventListeners) {
				eventListeners.delete(handler);

				if (eventListeners.size === 0) {
					listeners.delete(event);
				}
			}
		},

		/**
		 * Remove all event listeners
		 */
		removeAllListeners(event?: string): void {
			if (event) {
				listeners.delete(event);
			} else {
				listeners.clear();
			}
		},
	};
}

// ============================================================================
// Extension Host Service
// ============================================================================

/**
 * Extension host service proxy
 * Routes extension host operations to Cocoon
 */
export const ExtensionHostService: ServiceProxy = Object.assign(
	createServiceProxy("extension-host"),

	{
		/**
		 * Start extension host
		 */
		async start(extensionId: string): Promise<boolean> {
			return (await (this as unknown as ServiceProxy).invoke(
				"start",

				extensionId,
			)) as Promise<boolean>;
		},

		/**
		 * Stop extension host
		 */
		async stop(extensionId: string): Promise<boolean> {
			return (await (this as unknown as ServiceProxy).invoke(
				"stop",

				extensionId,
			)) as Promise<boolean>;
		},

		/**
		 * Restart extension host
		 */
		async restart(extensionId: string): Promise<boolean> {
			return (await (this as unknown as ServiceProxy).invoke(
				"restart",

				extensionId,
			)) as Promise<boolean>;
		},

		/**
		 * Call extension API
		 */
		async callExtensionAPI(
			extensionId: string,

			method: string,
			...args: unknown[]
		): Promise<unknown> {
			return await (this as unknown as ServiceProxy).invoke(
				"callAPI",

				extensionId,

				method,
				...args,
			);
		},

		/**
		 * Get extension host status
		 */
		async getStatus(): Promise<{ running: boolean; extensions: string[] }> {
			return (await (this as unknown as ServiceProxy).invoke(
				"getStatus",
			)) as Promise<{
				running: boolean;

				extensions: string[];
			}>;
		},
	},
);

// ============================================================================
// Search Service
// ============================================================================

/**
 * Search service proxy
 * Routes search operations to Cocoon
 */
export const SearchService: ServiceProxy = Object.assign(
	createServiceProxy("search"),

	{
		/**
		 * Perform search
		 */
		async search(query: string, options?: unknown): Promise<unknown[]> {
			return (await (this as unknown as ServiceProxy).invoke(
				"search",

				query,

				options,
			)) as Promise<unknown[]>;
		},

		/**
		 * Get search index status
		 */
		async getIndexStatus(): Promise<{ ready: boolean; documents: number }> {
			return (await (this as unknown as ServiceProxy).invoke(
				"getIndexStatus",
			)) as Promise<{
				ready: boolean;

				documents: number;
			}>;
		},

		/**
		 * Clear search index
		 */
		async clearIndex(): Promise<boolean> {
			return (await (this as unknown as ServiceProxy).invoke(
				"clearIndex",
			)) as Promise<boolean>;
		},
	},
);

// ============================================================================
// Debug Service
// ============================================================================

/**
 * Debug service proxy
 * Routes debug operations to Cocoon
 */
export const DebugService: ServiceProxy = Object.assign(
	createServiceProxy("debug"),

	{
		/**
		 * Start debug session
		 */
		async startSession(configuration: unknown): Promise<string> {
			return (await (this as unknown as ServiceProxy).invoke(
				"startSession",

				configuration,
			)) as Promise<string>;
		},

		/**
		 * Stop debug session
		 */
		async stopSession(sessionId: string): Promise<boolean> {
			return (await (this as unknown as ServiceProxy).invoke(
				"stopSession",

				sessionId,
			)) as Promise<boolean>;
		},

		/**
		 * Send debug command
		 */
		async sendCommand(
			sessionId: string,

			command: string,
			...args: unknown[]
		): Promise<unknown> {
			return await (this as unknown as ServiceProxy).invoke(
				"sendCommand",

				sessionId,

				command,
				...args,
			);
		},

		/**
		 * Get active debug sessions
		 */
		async getActiveSessions(): Promise<
			Array<{ id: string; name: string }>
		> {
			return (await (this as unknown as ServiceProxy).invoke(
				"getActiveSessions",
			)) as Promise<Array<{ id: string; name: string }>>;
		},
	},
);

// ============================================================================
// Storage Service
// ============================================================================

/**
 * Storage service proxy
 * Routes storage operations to Mountain
 */
export const StorageService: ServiceProxy = Object.assign(
	createServiceProxy("storage"),

	{
		/**
		 * Get item from storage
		 */
		async getItem(key: string): Promise<string | null> {
			return await invokeTauri<string | null>(Channel.StorageGet, [key]);
		},

		/**
		 * Set item in storage
		 */
		async setItem(key: string, value: string): Promise<boolean> {
			await invokeTauri<null>(Channel.StorageSet, [key, value]);

			return true;
		},

		/**
		 * Remove item from storage
		 */
		async removeItem(key: string): Promise<boolean> {
			await invokeTauri<null>(Channel.StorageDelete, [key]);

			return true;
		},

		/**
		 * Get all items in storage
		 */
		async getAllItems(): Promise<Record<string, string>> {
			const Pairs = await invokeTauri<Array<[string, string]>>(
				Channel.StorageGetItems,

				[],
			);

			return Object.fromEntries(Pairs ?? []);
		},

		/**
		 * Clear all storage: read the key set and delete each key through
		 * Mountain's `storage:delete` (there is no `storage:clear` channel).
		 */
		async clear(): Promise<boolean> {
			const Keys = await invokeTauri<string[]>(Channel.StorageKeys, []);

			for (const Key of Keys ?? []) {
				await invokeTauri<null>(Channel.StorageDelete, [Key]);
			}

			return true;
		},
	},
);

// ============================================================================
// Update Service
// ============================================================================

/**
 * Update service proxy
 * Routes update operations to Mountain
 */
export const UpdateService: ServiceProxy = Object.assign(
	createServiceProxy("update"),

	{
		/**
		 * Check for updates.
		 *
		 * Routes through `MountainIPCInvoke` via the colon-prefixed
		 * method name. Mountain's dispatcher arm lives in
		 * `IPC/WindServiceHandlers/mod.rs:2202` and mirrors VS Code's
		 * canonical `IUpdateService.checkForUpdates` method name. The
		 * previous shorter name (`update:check`) had no matching arm
		 * and silently failed - rename keeps Mountain as the single
		 * source of truth for the API surface.
		 */
		async checkForUpdates(): Promise<{
			available: boolean;

			version?: string;
		}> {
			return await invokeTauri<{ available: boolean; version?: string }>(
				Channel.UpdateCheckForUpdates,

				{},
			);
		},

		/**
		 * Download update.
		 * Mountain arm: `mod.rs:2203 update:downloadUpdate`.
		 */
		async downloadUpdate(): Promise<boolean> {
			return await invokeTauri<boolean>(Channel.UpdateDownloadUpdate, {});
		},

		/**
		 * Install update (apply staged download + relaunch on next
		 * quit). VS Code's `IUpdateService.applyUpdate` is the
		 * canonical name; Mountain arm: `mod.rs:2204 update:applyUpdate`.
		 */
		async installUpdate(): Promise<boolean> {
			return await invokeTauri<boolean>(Channel.UpdateApplyUpdate, {});
		},

		/**
		 * Get update status (initial state).
		 * Mountain arm: `mod.rs:2200 update:_getInitialState`.
		 */
		async getStatus(): Promise<{ state: string; progress: number }> {
			return await invokeTauri<{ state: string; progress: number }>(
				Channel.UpdateGetInitialState,

				{},
			);
		},
	},
);

// ============================================================================
// Shared Process Manager
// ============================================================================

/**
 * Shared process manager
 * Manages all shared process services
 */
class SharedProcessManager {
	// Service proxies
	private services: Map<SharedProcessService, ServiceProxy> = new Map();

	// Health check interval
	private healthCheckInterval: number | null = null;

	constructor() {
		// Register default services
		this.registerService(ExtensionHostService);

		this.registerService(SearchService);

		this.registerService(DebugService);

		this.registerService(StorageService);

		this.registerService(UpdateService);
	}

	/**
	 * Register a service proxy
	 */
	registerService(proxy: ServiceProxy): void {
		this.services.set(proxy.service, proxy);
	}

	/**
	 * Get service proxy
	 */
	getService(service: SharedProcessService): ServiceProxy | undefined {
		return this.services.get(service);
	}

	/**
	 * Get all services
	 */
	getAllServices(): Map<SharedProcessService, ServiceProxy> {
		return new Map(this.services);
	}

	/**
	 * Start health checks
	 */
	startHealthChecks(intervalMs: number = 30000): void {
		if (this.healthCheckInterval !== null) {
			return;
		}

		this.healthCheckInterval = window.setInterval(async () => {
			for (const [, proxy] of this.services.entries()) {
				try {
					proxy.ready = await proxy.healthCheck();
				} catch {
					proxy.ready = false;
				}
			}
		}, intervalMs);
	}

	/**
	 * Stop health checks
	 */
	stopHealthChecks(): void {
		if (this.healthCheckInterval !== null) {
			clearInterval(this.healthCheckInterval);

			this.healthCheckInterval = null;
		}
	}

	/**
	 * Initialize all services
	 */
	async initialize(): Promise<void> {
		for (const [, proxy] of this.services.entries()) {
			try {
				const isHealthy = await proxy.healthCheck();

				proxy.ready = isHealthy;
			} catch (error) {
				proxy.ready = false;
			}
		}

		// Start health checks
		this.startHealthChecks();
	}

	/**
	 * Shutdown all services
	 */
	async shutdown(): Promise<void> {
		this.stopHealthChecks();

		// Remove all listeners
		for (const proxy of this.services.values()) {
			proxy.removeAllListeners();
		}
	}
}

// ============================================================================
// Singleton Instance
// ============================================================================

let sharedProcessManager: SharedProcessManager | null = null;

/**
 * Get or create the shared process manager
 */
export function getSharedProcessManager(): SharedProcessManager {
	if (!sharedProcessManager) {
		sharedProcessManager = new SharedProcessManager();
	}

	return sharedProcessManager;
}

// ============================================================================
// Installation
// ============================================================================

/**
 * Install the shared process proxy
 */
export async function installSharedProcessProxy(): Promise<void> {
	if (typeof window === "undefined") {
		return;
	}

	// Prevent double installation
	if (window.__SHARED_PROCESS_PROXY_INSTALLED__) {
		return;
	}

	window.__SHARED_PROCESS_PROXY_INSTALLED__ = true;

	// Get shared process manager
	const manager = getSharedProcessManager();

	// Initialize services
	await manager.initialize();

	// Attach to window.vscode if available
	if (typeof window.vscode !== "undefined") {
		window.vscode.sharedProcess = {
			manager,

			ExtensionHostService,

			SearchService,

			DebugService,

			StorageService,

			UpdateService,
		};
	}

	// Make services globally available
	window.__SHARED_PROCESS__ = {
		manager,

		ExtensionHostService,

		SearchService,

		DebugService,

		StorageService,

		UpdateService,
	};
}

// ============================================================================
// Exports
// ============================================================================

export default {
	install: installSharedProcessProxy,

	getManager: getSharedProcessManager,

	// Service exports
	ExtensionHostService,

	SearchService,

	DebugService,

	StorageService,

	UpdateService,

	// Types
	SharedProcessManager,
};

// Auto-install on import
if (typeof window !== "undefined") {
	installSharedProcessProxy().catch((Error: unknown) => {
		globalThis.__LAND_POLYFILL_TELEMETRY__?.On(
			"polyfill.install",

			Error,

			{ Polyfill: "SharedProcessProxy" },
		);
	});
}
