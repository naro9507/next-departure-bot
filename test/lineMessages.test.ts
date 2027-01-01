import { describe, expect, test } from "bun:test";
import {
	busStopListMessage,
	busStopQuickReply,
	departureMessage,
	formatWait,
	minutesUntil,
} from "../src/utils/lineMessages";
import type { JSTTime } from "../src/utils/time";

const now = (hour: number, minute: number): JSTTime => ({
	hour,
	minute,
	dayType: "weekday",
	previousDayType: "weekday",
});

describe("formatWait / minutesUntil", () => {
	test.each([
		[0, "まもなく発車"],
		[1, "あと 1 分"],
		[59, "あと 59 分"],
		[60, "あと 1 時間"],
		[95, "あと 1 時間 35 分"],
	])("%i 分 → %s", (min, expected) => {
		expect(formatWait(min)).toBe(expected);
	});

	test("深夜便 (24:20) まで", () => {
		expect(minutesUntil({ hour: 24, minute: 20 }, now(23, 55))).toBe(25);
	});
});

describe("departureMessage", () => {
	const stop = { id: 1, name: "駅前" };

	test("その後の便がなければ「その後」を出さない", () => {
		const msg = departureMessage(stop, [{ hour: 12, minute: 15 }], now(12, 0), [stop]);
		expect(JSON.stringify(msg.contents.body)).not.toContain("その後");
		expect(msg.altText).toBe("駅前の次のバス: 12:15発 (あと 15 分)");
	});

	test("5 分以内は強調色", () => {
		const msg = departureMessage(stop, [{ hour: 12, minute: 3 }], now(12, 0), [stop]);
		expect(JSON.stringify(msg.contents.body)).toContain("#DC2626");
	});

	test("長いバス停名は altText の上限内", () => {
		const long = { id: 1, name: "あ".repeat(500) };
		const msg = departureMessage(long, [{ hour: 12, minute: 15 }], now(12, 0), [long]);
		expect([...msg.altText].length).toBeLessThanOrEqual(400);
	});
});

describe("busStopQuickReply", () => {
	test("最大 13 件 (12 件 + 一覧) でラベルは 20 文字まで", () => {
		const stops = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `とても長いバス停の名前その${i + 1}番目` }));
		const { items } = busStopQuickReply(stops);
		expect(items).toHaveLength(13);
		expect(items.at(-1)?.action.text).toBe("一覧");
		for (const item of items) expect([...item.action.label].length).toBeLessThanOrEqual(20);
	});
});

describe("busStopListMessage", () => {
	test("バス停がなければテキスト", () => {
		expect(busStopListMessage([])).toEqual({ type: "text", text: "バス停がまだ登録されていません" });
	});

	test("11 件以上は 10 件 + 残り件数", () => {
		const stops = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `停留所${i + 1}` }));
		const msg = busStopListMessage(stops) as any;
		const body = msg.contents.body.contents;
		expect(body.filter((c: any) => c.type === "button")).toHaveLength(10);
		expect(body.at(-1).text).toBe("ほか 2 件は番号を送ってください");
	});
});
