import { describe, expect, test } from "bun:test";
import { parseVars } from "../scripts/setup";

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
