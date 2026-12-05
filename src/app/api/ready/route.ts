import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { createReadyHandler } from "@/lib/health-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createReadyHandler({
	checkDatabase: async () => {
		await db.execute(sql`select 1`);
	},
});
