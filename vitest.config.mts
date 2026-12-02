import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
	},
	test: {
		// Vitest 5 only allows passWithNoTests at the root level; it is here so
		// the integration project (empty until the database task lands) is
		// tolerated.
		passWithNoTests: true,
		// Report-only for now: Task 23 closes the coverage gaps, Task 24 adds
		// the 80% gate to CI. Measured paths are the business and UI logic
		// (src/lib/**, src/components/**) plus the server-action seams
		// (src/app/**/actions.ts); route handlers, pages and layouts are
		// framework glue covered by integration/E2E, and the two
		// src/lib/db/test-* files are test infrastructure, so none of those
		// are measured.
		coverage: {
			provider: "v8",
			reportsDirectory: "./coverage",
			reporter: ["text", "html", "json-summary"],
			clean: true,
			include: ["src/lib/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}", "src/app/**/actions.ts"],
			exclude: [
				"**/*.spec.{ts,tsx}",
				"**/*.integration.spec.ts",
				"src/lib/db/test-helpers.ts",
				"src/lib/db/test-guard.ts",
			],
		},
		projects: [
			{
				test: {
					name: "unit",
					environment: "node",
					include: ["src/**/*.spec.ts"],
					exclude: ["**/node_modules/**", "src/**/*.integration.spec.ts"],
					setupFiles: ["./vitest.setup.ts"],
				},
			},
			{
				plugins: [react()],
				test: {
					name: "dom",
					environment: "jsdom",
					include: ["src/**/*.spec.tsx"],
					setupFiles: ["./vitest.setup.ts"],
				},
			},
			{
				test: {
					name: "integration",
					environment: "node",
					include: ["src/**/*.integration.spec.ts"],
					setupFiles: ["./vitest.integration.setup.ts"],
					fileParallelism: false,
				},
			},
		],
	},
});
