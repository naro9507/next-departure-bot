#!/usr/bin/env bun
// CLI スクリプトなので標準出力への表示は意図どおり
/* oxlint-disable no-console */
/**
 * 本番環境のセットアップ (無料枠のみ・独自ドメイン不要)
 *
 *   bun run setup                 # DB 作成 → スキーマ適用 → デプロイ → シークレット → LINE Webhook
 *   bun run setup --secrets-only  # .prod.vars を変えたあと、シークレットだけ更新
 *
 * 前提:
 *   - turso CLI にログイン済み (turso auth login)
 *   - wrangler にログイン済み (bunx wrangler login)
 *   - .prod.vars に LINE の値を記入済み (.prod.vars.example をコピー)
 *
 * 何度実行しても安全 (DB は既にあれば作り直さない)。
 * テスト用に TURSO_BIN / WRANGLER_BIN / DB_PUSH_BIN でコマンドを、LINE_API_FETCH=skip で LINE API 呼び出しを差し替えられる。
 */
import { randomBytes } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bin, fail, info, readVars, run, setVar, step, VARS_FILE, warn } from "./lib";
import { configureLineWebhook } from "./lineWebhook";

const DB_NAME = process.env.DB_NAME ?? "next-departure-bot";
const TURSO = bin("TURSO_BIN", "turso");
const WRANGLER = bin("WRANGLER_BIN", "bunx wrangler");
const DB_PUSH = bin("DB_PUSH_BIN", "bun run db:push");
const secretsOnly = process.argv.includes("--secrets-only");

export const REQUIRED_VARS = ["LINE_CHANNEL_SECRET", "LINE_CHANNEL_ACCESS_TOKEN"] as const;
export const OPTIONAL_VARS = ["ALEXA_APP_ID", "ADMIN_API_TOKEN"] as const;

function loadVars(): Record<string, string> {
	const vars = readVars();
	const missing = REQUIRED_VARS.filter((k) => !vars[k] || vars[k].startsWith("your-"));
	if (missing.length > 0) fail(`${VARS_FILE} に値がありません: ${missing.join(", ")}`);

	if (!vars.ADMIN_API_TOKEN) {
		vars.ADMIN_API_TOKEN = randomBytes(32).toString("base64url");
		setVar("ADMIN_API_TOKEN", vars.ADMIN_API_TOKEN);
		info(`ADMIN_API_TOKEN を生成して ${VARS_FILE} に保存しました (初回のパスキー登録で使います)`);
	}
	return vars;
}

function checkLogin() {
	step("ログイン状態を確認");
	if (!run([...TURSO, "auth", "whoami"], { allowFail: true }).ok) {
		fail("turso にログインしていません: turso auth login");
	}
	if (!run([...WRANGLER, "whoami"], { allowFail: true }).ok) {
		fail("wrangler にログインしていません: bunx wrangler login");
	}
	info("OK");
}

/** DB を (なければ) 作り、URL と Worker 用トークンを返す */
function setupDatabase() {
	step(`Turso DB「${DB_NAME}」を準備`);
	if (run([...TURSO, "db", "show", DB_NAME, "--url"], { allowFail: true }).ok) {
		info("既にあるので作成をスキップ");
	} else {
		run([...TURSO, "db", "create", DB_NAME]);
		info("作成しました");
	}
	const url = run([...TURSO, "db", "show", DB_NAME, "--url"]).out;
	if (!url.startsWith("libsql://")) fail(`DB の URL を取得できませんでした: ${url}`);
	const token = run([...TURSO, "db", "tokens", "create", DB_NAME]).out;
	info(`URL: ${url}`);
	return { url, token };
}

function pushSchema(url: string, token: string) {
	step("DB スキーマを適用 (drizzle-kit push)");
	run(DB_PUSH, { env: { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token } });
	info("OK");
}

function deploy(): string | null {
	step("Worker をデプロイ");
	const { out } = run([...WRANGLER, "deploy", "--minify"]);
	const url = out.match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0] ?? null;
	if (url) {
		// alexa:deploy などが使う
		setVar("WORKER_URL", url);
		info(`${url} (${VARS_FILE} の WORKER_URL に保存)`);
	} else {
		warn("デプロイ先 URL を読み取れませんでした。WORKER_URL を手で書いてください");
	}
	return url;
}

function putSecrets(secrets: Record<string, string>) {
	step(`Workers シークレットを設定 (${Object.keys(secrets).join(", ")})`);
	// 一時ファイルは実行後すぐ消す。値は画面に出さない
	const file = join(tmpdir(), `ndb-secrets-${process.pid}.json`);
	writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
	try {
		run([...WRANGLER, "secret", "bulk", file]);
	} finally {
		rmSync(file, { force: true });
	}
	info("OK");
}

async function setupLineWebhook(accessToken: string, workerUrl: string) {
	const endpoint = `${workerUrl}/line`;
	step(`LINE の Webhook URL を設定 (${endpoint})`);
	if (process.env.LINE_API_FETCH === "skip") {
		info("LINE_API_FETCH=skip のためスキップ");
		return;
	}
	try {
		const { active, test } = await configureLineWebhook(accessToken, endpoint);
		info("Webhook URL を設定しました");
		if (test.success) info(`テスト送信 OK (Worker の応答 ${test.statusCode})`);
		else warn(`テスト送信に失敗: ${test.statusCode ?? ""} ${test.reason ?? ""} ${test.detail ?? ""}`);
		if (!active) {
			warn("「Webhook の利用」がオフです。LINE Developers Console → Messaging API 設定でオンにしてください");
		}
	} catch (e) {
		warn(`${e instanceof Error ? e.message : e}`);
		warn("LINE_CHANNEL_ACCESS_TOKEN (長期) が正しいか確認してください");
	}
}

async function main() {
	const vars = loadVars();
	checkLogin();

	// 空の値 (Alexa を使わない場合の ALEXA_APP_ID など) は設定しない
	const app: Record<string, string> = {};
	for (const k of [...REQUIRED_VARS, ...OPTIONAL_VARS]) if (vars[k]) app[k] = vars[k];

	if (secretsOnly) {
		// DB の値は .prod.vars に書かれていれば使う。なければ新しいトークンを発行
		const db = vars.TURSO_DATABASE_URL && vars.TURSO_AUTH_TOKEN
			? { url: vars.TURSO_DATABASE_URL, token: vars.TURSO_AUTH_TOKEN }
			: setupDatabase();
		putSecrets({ ...app, TURSO_DATABASE_URL: db.url, TURSO_AUTH_TOKEN: db.token });
		console.log("\n✔ シークレットを更新しました");
		return;
	}

	const db = setupDatabase();
	pushSchema(db.url, db.token);
	const workerUrl = deploy();
	putSecrets({ ...app, TURSO_DATABASE_URL: db.url, TURSO_AUTH_TOKEN: db.token });
	if (workerUrl) await setupLineWebhook(vars.LINE_CHANNEL_ACCESS_TOKEN, workerUrl);

	const base = workerUrl ?? "https://<worker>.<subdomain>.workers.dev";
	console.log(`
✔ セットアップ完了

次にやること:
  1. 管理画面 ${base}/admin を開き、${VARS_FILE} の ADMIN_API_TOKEN でパスキーを登録
  2. バス停と時刻表を登録
  3. LINE 公式アカウントの「応答メッセージ」(自動応答) をオフ (LINE Official Account Manager → 応答設定)
  4. (Alexa を使う場合) bun run alexa:deploy
`);
}

if (import.meta.main) await main();
