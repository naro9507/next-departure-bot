#!/usr/bin/env bun
// CLI スクリプトなので標準出力への表示は意図どおり
/* oxlint-disable no-console */
/**
 * 本番環境のセットアップ (無料枠のみ・独自ドメイン不要)
 *
 *   bun run setup                 # 初回: DB 作成 → スキーマ適用 → デプロイ → シークレット設定
 *   bun run setup --secrets-only  # .prod.vars を変えたあと、シークレットだけ更新
 *
 * 前提:
 *   - turso CLI にログイン済み (turso auth login)
 *   - wrangler にログイン済み (bunx wrangler login)
 *   - .prod.vars に LINE / Alexa の値を記入済み (.prod.vars.example をコピー)
 *
 * 何度実行しても安全 (DB は既にあれば作り直さない)。
 * テスト用に TURSO_BIN / WRANGLER_BIN / DB_PUSH_BIN でコマンドを差し替えられる。
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DB_NAME = process.env.DB_NAME ?? "next-departure-bot";
const VARS_FILE = ".prod.vars";
const TURSO = (process.env.TURSO_BIN ?? "turso").split(" ");
const WRANGLER = (process.env.WRANGLER_BIN ?? "bunx wrangler").split(" ");
const DB_PUSH = (process.env.DB_PUSH_BIN ?? "bun run db:push").split(" ");
const secretsOnly = process.argv.includes("--secrets-only");

const REQUIRED_VARS = ["LINE_CHANNEL_SECRET", "LINE_CHANNEL_ACCESS_TOKEN"] as const;
const OPTIONAL_VARS = ["ALEXA_APP_ID", "ADMIN_API_TOKEN"] as const;

function step(msg: string) {
	console.log(`\n▶ ${msg}`);
}

function fail(msg: string): never {
	console.error(`\n✘ ${msg}`);
	process.exit(1);
}

/** コマンドを実行して stdout を返す。失敗したら stderr を表示して終了 */
function run(cmd: string[], opts: { env?: Record<string, string>; allowFail?: boolean } = {}) {
	const proc = Bun.spawnSync(cmd, {
		env: { ...process.env, ...opts.env },
		stdout: "pipe",
		stderr: "pipe",
	});
	const out = proc.stdout.toString().trim();
	if (proc.exitCode !== 0 && !opts.allowFail) {
		fail(`${cmd.join(" ")} が失敗しました\n${proc.stderr.toString().trim() || out}`);
	}
	return { ok: proc.exitCode === 0, out };
}

/** KEY=VALUE 形式 (# はコメント) を読む */
export function parseVars(text: string): Record<string, string> {
	const vars: Record<string, string> = {};
	for (const line of text.split(/\r?\n/)) {
		const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
		if (!m || line.trimStart().startsWith("#")) continue;
		vars[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
	}
	return vars;
}

function loadVars(): Record<string, string> {
	if (!existsSync(VARS_FILE)) {
		fail(`${VARS_FILE} がありません。cp .prod.vars.example ${VARS_FILE} で作成して値を記入してください`);
	}
	const vars = parseVars(readFileSync(VARS_FILE, "utf8"));
	const missing = REQUIRED_VARS.filter((k) => !vars[k] || vars[k].startsWith("your-"));
	if (missing.length > 0) fail(`${VARS_FILE} に値がありません: ${missing.join(", ")}`);

	if (!vars.ADMIN_API_TOKEN) {
		vars.ADMIN_API_TOKEN = randomBytes(32).toString("base64url");
		const text = readFileSync(VARS_FILE, "utf8").replace(/^ADMIN_API_TOKEN=.*$/m, "");
		writeFileSync(VARS_FILE, `${text.trimEnd()}\nADMIN_API_TOKEN=${vars.ADMIN_API_TOKEN}\n`);
		console.log(`  ADMIN_API_TOKEN を生成して ${VARS_FILE} に保存しました (初回のパスキー登録で使います)`);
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
	console.log("  OK");
}

/** DB を (なければ) 作り、URL と Worker 用トークンを返す */
function setupDatabase() {
	step(`Turso DB「${DB_NAME}」を準備`);
	const exists = run([...TURSO, "db", "show", DB_NAME, "--url"], { allowFail: true });
	if (exists.ok) {
		console.log("  既にあるので作成をスキップ");
	} else {
		run([...TURSO, "db", "create", DB_NAME]);
		console.log("  作成しました");
	}
	const url = run([...TURSO, "db", "show", DB_NAME, "--url"]).out;
	if (!url.startsWith("libsql://")) fail(`DB の URL を取得できませんでした: ${url}`);
	const token = run([...TURSO, "db", "tokens", "create", DB_NAME]).out;
	console.log(`  URL: ${url}`);
	return { url, token };
}

function pushSchema(url: string, token: string) {
	step("DB スキーマを適用 (drizzle-kit push)");
	run(DB_PUSH, { env: { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token } });
	console.log("  OK");
}

function deploy(): string | null {
	step("Worker をデプロイ");
	const { out } = run([...WRANGLER, "deploy", "--minify"]);
	const url = out.match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0] ?? null;
	console.log(`  ${url ?? "OK"}`);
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
	console.log("  OK");
}

function main() {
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

	const base = workerUrl ?? "https://<worker>.<subdomain>.workers.dev";
	console.log(`
✔ セットアップ完了

次にやること:
  1. 管理画面 ${base}/admin を開き、${VARS_FILE} の ADMIN_API_TOKEN でパスキーを登録
  2. バス停と時刻表を登録
  3. LINE Developers Console の Webhook URL に ${base}/line を設定し「Webhook の利用」をオン
     (LINE 公式アカウントの自動応答メッセージはオフ)
  4. (Alexa を使う場合) スキルのエンドポイントに ${base}/alexa を設定
`);
}

if (import.meta.main) main();
