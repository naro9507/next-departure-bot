import { describe, expect, test } from "bun:test";
import { configureLineWebhook } from "../scripts/lineWebhook";

function fakeLine(opts: { setStatus?: number; active?: boolean; testResult?: object } = {}) {
	const calls: { method: string; url: string; body?: unknown; auth: string | null }[] = [];
	const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		const method = init?.method ?? "GET";
		calls.push({
			method,
			url,
			body: init?.body ? JSON.parse(String(init.body)) : undefined,
			auth: new Headers(init?.headers).get("Authorization"),
		});
		if (method === "PUT") return new Response(opts.setStatus === 400 ? "bad" : "{}", { status: opts.setStatus ?? 200 });
		if (url.endsWith("/endpoint")) return Response.json({ endpoint: "x", active: opts.active ?? true });
		return Response.json(opts.testResult ?? { success: true, statusCode: 200, reason: "OK" });
	}) as typeof fetch;
	return { fn, calls };
}

describe("configureLineWebhook", () => {
	const endpoint = "https://next-departure-bot.me.workers.dev/line";

	test("URL を設定 → 状態取得 → テスト送信の順に呼ぶ", async () => {
		const { fn, calls } = fakeLine();
		const r = await configureLineWebhook("tok", endpoint, fn);
		expect(r).toEqual({ active: true, test: { success: true, statusCode: 200, reason: "OK" } });
		expect(calls.map((c) => `${c.method} ${c.url.replace("https://api.line.me/v2/bot/channel/webhook", "")}`)).toEqual([
			"PUT /endpoint",
			"GET /endpoint",
			"POST /test",
		]);
		expect(calls[0].body).toEqual({ endpoint });
		expect(calls.every((c) => c.auth === "Bearer tok")).toBe(true);
	});

	test("「Webhook の利用」オフとテスト失敗を返す", async () => {
		const { fn } = fakeLine({ active: false, testResult: { success: false, statusCode: 401, reason: "ERROR" } });
		const r = await configureLineWebhook("tok", endpoint, fn);
		expect(r.active).toBe(false);
		expect(r.test.success).toBe(false);
	});

	test("URL 設定が失敗したら例外", async () => {
		const { fn } = fakeLine({ setStatus: 400 });
		await expect(configureLineWebhook("tok", endpoint, fn)).rejects.toThrow("Webhook URL の設定に失敗しました (400)");
	});
});
