// LINE Messaging API で Webhook URL を設定・検証する
// https://developers.line.biz/ja/reference/messaging-api/#set-webhook-endpoint-url

const API = "https://api.line.me/v2/bot/channel/webhook";

export interface WebhookResult {
	/** LINE Developers Console の「Webhook の利用」がオンか */
	active: boolean;
	/** LINE から Worker へのテスト送信の結果 */
	test: { success: boolean; statusCode?: number; reason?: string; detail?: string };
}

export async function configureLineWebhook(
	accessToken: string,
	endpoint: string,
	fetchFn: typeof fetch = fetch,
): Promise<WebhookResult> {
	const headers = {
		Authorization: `Bearer ${accessToken}`,
		"Content-Type": "application/json",
	};

	const set = await fetchFn(`${API}/endpoint`, {
		method: "PUT",
		headers,
		body: JSON.stringify({ endpoint }),
	});
	if (!set.ok) {
		throw new Error(`Webhook URL の設定に失敗しました (${set.status}): ${await set.text()}`);
	}

	const info = await fetchFn(`${API}/endpoint`, { headers });
	const { active } = (await info.json()) as { active: boolean };

	const testRes = await fetchFn(`${API}/test`, {
		method: "POST",
		headers,
		body: JSON.stringify({ endpoint }),
	});
	const test = (await testRes.json()) as WebhookResult["test"];

	return { active, test };
}
