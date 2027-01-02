import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildManifest, readSkillId } from "../scripts/alexaDeploy";

describe("buildManifest", () => {
	const template = readFileSync("alexa/skill.template.json", "utf8");

	test("エンドポイントに Worker の URL を入れる (末尾スラッシュは除く)", () => {
		const m = JSON.parse(buildManifest(template, "https://next-departure-bot.me.workers.dev/"));
		expect(m.manifest.apis.custom.endpoint).toEqual({
			uri: "https://next-departure-bot.me.workers.dev/alexa",
			sslCertificateType: "Wildcard",
		});
		expect(JSON.stringify(m)).not.toContain("__WORKER_URL__");
	});

	test("https 以外は拒否", () => {
		expect(() => buildManifest(template, "http://localhost:8787")).toThrow("https://");
	});
});

describe("readSkillId", () => {
	test("default プロファイルのスキル ID", () => {
		expect(readSkillId(JSON.stringify({ askcliStatesVersion: "2020-03-31", profiles: { default: { skillId: "amzn1.ask.skill.x" } } })))
			.toBe("amzn1.ask.skill.x");
	});
	test("未作成なら null", () => {
		expect(readSkillId(JSON.stringify({ profiles: { default: {} } }))).toBeNull();
	});
});

describe("対話モデル", () => {
	const model = JSON.parse(readFileSync("alexa/skill-package/interactionModels/custom/ja-JP.json", "utf8"))
		.interactionModel.languageModel;

	test("ハンドラが読むインテント・スロットと一致する", () => {
		const intent = model.intents.find((i: { name: string }) => i.name === "GetNextBusIntent");
		expect(intent.slots).toEqual([{ name: "BusStop", type: "AMAZON.NUMBER" }]);
		for (const s of intent.samples) expect(s).toContain("{BusStop}");
	});

	test("呼び出し名がマニフェストのスキル名と同じ", () => {
		const manifest = JSON.parse(readFileSync("alexa/skill.template.json", "utf8"));
		expect(model.invocationName).toBe(manifest.manifest.publishingInformation.locales["ja-JP"].name);
	});
});
