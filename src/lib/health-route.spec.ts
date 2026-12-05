import { describe, expect, it, vi } from "vitest";
import { createHealthHandler, createReadyHandler } from "./health-route";

describe("health-route", () => {
	it("should return 200 with the ok payload", async () => {
		const response = createHealthHandler()();

		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toContain("application/json");
		expect(response.headers.get("cache-control")).toBe("no-store");
		await expect(response.json()).resolves.toEqual({ status: "ok" });
	});

	it("should report ready when the database check succeeds", async () => {
		const checkDatabase = vi.fn(async () => undefined);

		const response = await createReadyHandler({ checkDatabase })();

		expect(checkDatabase).toHaveBeenCalledTimes(1);
		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toContain("application/json");
		expect(response.headers.get("cache-control")).toBe("no-store");
		await expect(response.json()).resolves.toEqual({ status: "ready" });
	});

	it("should report unavailable when the database check rejects", async () => {
		const checkDatabase = vi.fn(async () => {
			throw new Error("db down");
		});

		const response = await createReadyHandler({ checkDatabase })();

		expect(response.status).toBe(503);
		expect(checkDatabase).toHaveBeenCalledTimes(1);
		expect(response.headers.get("content-type")).toContain("application/json");
		expect(response.headers.get("cache-control")).toBe("no-store");
		const body = await response.text();
		expect(JSON.parse(body)).toEqual({ status: "unavailable" });
		expect(body).not.toContain("db down");
	});

	it("should report unavailable when the database check throws synchronously", async () => {
		const checkDatabase = vi.fn(() => {
			throw new Error("db down");
		});

		const response = await createReadyHandler({ checkDatabase })();

		expect(response.status).toBe(503);
		expect(checkDatabase).toHaveBeenCalledTimes(1);
		expect(response.headers.get("content-type")).toContain("application/json");
		expect(response.headers.get("cache-control")).toBe("no-store");
		const body = await response.text();
		expect(JSON.parse(body)).toEqual({ status: "unavailable" });
		expect(body).not.toContain("db down");
	});
});
