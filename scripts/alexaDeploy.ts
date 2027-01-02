#!/usr/bin/env bun
// CLI スクリプトなので標準出力への表示は意図どおり
/* oxlint-disable no-console */
/**
 * Alexa スキルを作成・更新する (ASK CLI)
 *
 *   bun run alexa:deploy
 *
 * 前提:
 *   - bun run setup 済み (.prod.vars に WORKER_URL がある)
 *   - ASK CLI に Amazon 開発者アカウントでログイン済み (bunx ask-cli configure)
 *
 * スキル定義は alexa/ (skill.template.json と対話モデル)。
 * 初回はスキルを作成し、スキル ID を .prod.vars の ALEXA_APP_ID に保存して Workers シークレットも更新する。
 * テスト用に ASK_BIN / SETUP_BIN でコマンドを差し替えられる。
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bin, fail, info, readVars, run, setVar, step, VARS_FILE, warn } from "./lib";

const ALEXA_DIR = process.env.ALEXA_DIR ?? "alexa";
const ASK = bin("ASK_BIN", "bunx ask-cli");
const SETUP = bin("SETUP_BIN", "bun scripts/setup.ts");

/** テンプレートの __WORKER_URL__ を実際の URL にする */
export function buildManifest(template: string, workerUrl: string): string {
	const url = workerUrl.replace(/\/+$/, "");
	if (!url.startsWith("https://")) throw new Error(`WORKER_URL は https:// で始まる必要があります: ${workerUrl}`);
	return template.replaceAll("__WORKER_URL__", url);
}

/** ASK CLI が書き出す .ask/ask-states.json からスキル ID を読む */
export function readSkillId(statesJson: string): string | null {
	const states = JSON.parse(statesJson) as { profiles?: Record<string, { skillId?: string }> };
	return states.profiles?.default?.skillId || null;
}

function main() {
	const vars = readVars();
	if (!vars.WORKER_URL) fail(`${VARS_FILE} に WORKER_URL がありません。先に bun run setup を実行してください`);

	step("スキル定義を生成");
	const template = readFileSync(join(ALEXA_DIR, "skill.template.json"), "utf8");
	writeFileSync(join(ALEXA_DIR, "skill-package", "skill.json"), buildManifest(template, vars.WORKER_URL));
	info(`エンドポイント: ${vars.WORKER_URL.replace(/\/+$/, "")}/alexa`);

	step("ASK CLI でデプロイ (スキル作成/更新・対話モデルのビルド)");
	const deployed = run([...ASK, "deploy"], { cwd: ALEXA_DIR, allowFail: true });
	if (!deployed.ok) {
		fail(`ask deploy が失敗しました。未ログインなら bunx ask-cli configure を実行してください\n${deployed.err || deployed.out}`);
	}
	info("OK");

	const statesFile = join(ALEXA_DIR, ".ask", "ask-states.json");
	const skillId = existsSync(statesFile) ? readSkillId(readFileSync(statesFile, "utf8")) : null;
	if (!skillId) fail(`スキル ID を ${statesFile} から読めませんでした`);
	info(`スキル ID: ${skillId}`);

	step("開発ステージでテストを有効化");
	const enabled = run([...ASK, "smapi", "set-skill-enablement", "--skill-id", skillId, "--stage", "development"], {
		allowFail: true,
	});
	if (enabled.ok) info("OK");
	else warn("有効化に失敗しました。Alexa Developer Console の「テスト」タブで「開発中」を選んでください");

	if (vars.ALEXA_APP_ID === skillId) {
		info("ALEXA_APP_ID は設定済み");
	} else {
		step("ALEXA_APP_ID を保存して Workers シークレットを更新");
		setVar("ALEXA_APP_ID", skillId);
		run(SETUP.concat("--secrets-only"));
		info("OK");
	}

	console.log(`
✔ Alexa スキルをデプロイしました

  Alexa Developer Console のシミュレータ、または同じアカウントの Echo で
  「アレクサ、バス時刻案内を開いて」→「1番」と話しかけて確認してください
`);
}

if (import.meta.main) main();
