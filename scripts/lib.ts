// scripts/ 共通のヘルパー (CLI 用なので標準出力への表示は意図どおり)
/* oxlint-disable no-console */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export const VARS_FILE = process.env.VARS_FILE ?? ".prod.vars";

export function step(msg: string) {
	console.log(`\n▶ ${msg}`);
}

export function info(msg: string) {
	console.log(`  ${msg}`);
}

export function warn(msg: string) {
	console.log(`  ⚠ ${msg}`);
}

export function fail(msg: string): never {
	console.error(`\n✘ ${msg}`);
	process.exit(1);
}

/** 環境変数 (例: "bunx wrangler") をコマンド配列にする。テストで差し替えられるようにする */
export function bin(envName: string, fallback: string): string[] {
	return (process.env[envName] ?? fallback).split(" ");
}

/** コマンドを実行して stdout を返す。失敗したら stderr を表示して終了 (allowFail なら ok=false を返す) */
export function run(
	cmd: string[],
	opts: { env?: Record<string, string>; allowFail?: boolean; cwd?: string } = {},
) {
	const proc = Bun.spawnSync(cmd, {
		cwd: opts.cwd,
		env: { ...process.env, ...opts.env },
		stdout: "pipe",
		stderr: "pipe",
	});
	const out = proc.stdout.toString().trim();
	const err = proc.stderr.toString().trim();
	if (proc.exitCode !== 0 && !opts.allowFail) {
		fail(`${cmd.join(" ")} が失敗しました\n${err || out}`);
	}
	return { ok: proc.exitCode === 0, out, err };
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

export function readVars(): Record<string, string> {
	if (!existsSync(VARS_FILE)) {
		fail(`${VARS_FILE} がありません。cp .prod.vars.example ${VARS_FILE} で作成して値を記入してください`);
	}
	return parseVars(readFileSync(VARS_FILE, "utf8"));
}

/** .prod.vars の KEY を書き換える (なければ末尾に追加)。コメントや他の行はそのまま */
export function setVarInText(text: string, key: string, value: string): string {
	const re = new RegExp(`^\\s*${key}\\s*=.*$`, "m");
	if (re.test(text)) return text.replace(re, `${key}=${value}`);
	return `${text.trimEnd()}\n${key}=${value}\n`;
}

export function setVar(key: string, value: string) {
	writeFileSync(VARS_FILE, setVarInText(readFileSync(VARS_FILE, "utf8"), key, value));
}
