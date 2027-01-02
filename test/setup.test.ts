import { describe, expect, test } from "bun:test";
import { parseVars, setVarInText } from "../scripts/lib";

describe("parseVars (.prod.vars)", () => {
	test("KEY=VALUE を読み、コメント・空行・引用符を扱う", () => {
		expect(parseVars(`# comment
LINE_CHANNEL_SECRET=abc
  LINE_CHANNEL_ACCESS_TOKEN = "x=y z"

ALEXA_APP_ID=
# ADMIN_API_TOKEN=ignored
ADMIN_API_TOKEN='tok'`)).toEqual({
			LINE_CHANNEL_SECRET: "abc",
			LINE_CHANNEL_ACCESS_TOKEN: "x=y z",
			ALEXA_APP_ID: "",
			ADMIN_API_TOKEN: "tok",
		});
	});
});

describe("setVarInText", () => {
	test("既存のキーは書き換え、他の行とコメントは残す", () => {
		expect(setVarInText("# c\nA=1\nB=2\n", "A", "x")).toBe("# c\nA=x\nB=2\n");
	});
	test("なければ末尾に追加", () => {
		expect(setVarInText("A=1", "WORKER_URL", "https://w.dev")).toBe("A=1\nWORKER_URL=https://w.dev\n");
	});
	test("コメントアウトされたキーは書き換えない", () => {
		expect(setVarInText("# A=old\n", "A", "new")).toBe("# A=old\nA=new\n");
	});
});
