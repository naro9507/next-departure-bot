// LINE の返信メッセージ (Flex Message / クイックリプライ) を組み立てる純粋関数。
// 仕様: https://developers.line.biz/ja/reference/messaging-api/#flex-message

import type { Departure } from "../repository/timeTable";
import { formatTime, type JSTTime } from "./time";

export interface BusStopSummary {
	id: number;
	name: string;
}

// LINE の上限
const QUICK_REPLY_MAX = 13;
const QUICK_REPLY_LABEL_MAX = 20;
const BUTTON_LABEL_MAX = 40;
const ALT_TEXT_MAX = 400;
/** 一覧カードに並べるボタンの最大数 (多すぎるとカードが縦に長くなる) */
const LIST_BUTTON_MAX = 10;

const COLOR = {
	primary: "#1D4ED8",
	sub: "#64748B",
	text: "#0F172A",
	headerBg: "#EFF6FF",
	soon: "#DC2626",
};

const truncate = (s: string, max: number) =>
	[...s].length <= max ? s : `${[...s].slice(0, max - 1).join("")}…`;

const nowLabel = (now: JSTTime) => `${formatTime(now.hour, now.minute)} 現在`;

/** 現在時刻から何分後か。日付をまたぐ便 (hour >= 24) もそのまま計算できる */
export function minutesUntil(dep: Departure, now: JSTTime): number {
	return dep.hour * 60 + dep.minute - (now.hour * 60 + now.minute);
}

export function formatWait(minutes: number): string {
	if (minutes <= 0) return "まもなく発車";
	if (minutes < 60) return `あと ${minutes} 分`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m === 0 ? `あと ${h} 時間` : `あと ${h} 時間 ${m} 分`;
}

/** 返信の下に出るボタン。バス停名をタップするとその番号を送る */
export function busStopQuickReply(stops: BusStopSummary[]) {
	const items = stops.slice(0, QUICK_REPLY_MAX - 1).map((s) => ({
		type: "action",
		action: {
			type: "message",
			label: truncate(s.name, QUICK_REPLY_LABEL_MAX),
			text: String(s.id),
		},
	}));
	items.push({
		type: "action",
		action: { type: "message", label: "バス停一覧", text: "一覧" },
	});
	return { items };
}

function header(busStopName: string, now: JSTTime) {
	return {
		type: "box",
		layout: "vertical",
		backgroundColor: COLOR.headerBg,
		paddingAll: "16px",
		spacing: "xs",
		contents: [
			{
				type: "box",
				layout: "horizontal",
				contents: [
					{ type: "text", text: "🚌 次のバス", size: "xs", color: COLOR.sub, flex: 1 },
					{ type: "text", text: nowLabel(now), size: "xs", color: COLOR.sub, align: "end", flex: 1 },
				],
			},
			{
				type: "text",
				text: busStopName,
				size: "lg",
				weight: "bold",
				color: COLOR.text,
				wrap: true,
			},
		],
	};
}

function footer(busStopId: number) {
	return {
		type: "box",
		layout: "horizontal",
		spacing: "sm",
		contents: [
			{
				type: "button",
				style: "primary",
				color: COLOR.primary,
				height: "sm",
				action: { type: "message", label: "更新", text: String(busStopId) },
			},
			{
				type: "button",
				style: "secondary",
				height: "sm",
				action: { type: "message", label: "バス停一覧", text: "一覧" },
			},
		],
	};
}

/** 次のバスのカード。departures[0] を大きく、残りを「その後」として並べる */
export function departureMessage(
	busStop: BusStopSummary,
	departures: Departure[],
	now: JSTTime,
	stops: BusStopSummary[],
) {
	const [next, ...later] = departures;
	const wait = minutesUntil(next, now);
	const nextTime = formatTime(next.hour, next.minute);

	const body = {
		type: "box",
		layout: "vertical",
		paddingAll: "16px",
		spacing: "md",
		contents: [
			{
				type: "box",
				layout: "baseline",
				spacing: "md",
				contents: [
					{
						type: "text",
						text: nextTime,
						size: "3xl",
						weight: "bold",
						color: COLOR.primary,
						flex: 0,
					},
					{
						type: "text",
						text: formatWait(wait),
						size: "md",
						weight: "bold",
						color: wait <= 5 ? COLOR.soon : COLOR.text,
					},
				],
			},
			...(later.length > 0
				? [
					{ type: "separator" },
					{ type: "text", text: "その後", size: "xs", color: COLOR.sub },
					...later.map((d) => ({
						type: "box",
						layout: "horizontal",
						contents: [
							{
								type: "text",
								text: formatTime(d.hour, d.minute),
								size: "md",
								color: COLOR.text,
							},
							{
								type: "text",
								text: formatWait(minutesUntil(d, now)),
								size: "sm",
								color: COLOR.sub,
								align: "end",
							},
						],
					})),
				]
				: []),
		],
	};

	return {
		type: "flex",
		altText: truncate(`${busStop.name}の次のバス: ${nextTime}発 (${formatWait(wait)})`, ALT_TEXT_MAX),
		contents: {
			type: "bubble",
			header: header(busStop.name, now),
			body,
			footer: footer(busStop.id),
		},
		quickReply: busStopQuickReply(stops),
	};
}

/** 本日の残りのバスがないときのカード */
export function noMoreBusMessage(
	busStop: BusStopSummary,
	now: JSTTime,
	stops: BusStopSummary[],
) {
	return {
		type: "flex",
		altText: truncate(`${busStop.name}の本日の残りのバスはありません`, ALT_TEXT_MAX),
		contents: {
			type: "bubble",
			header: header(busStop.name, now),
			body: {
				type: "box",
				layout: "vertical",
				paddingAll: "16px",
				contents: [
					{
						type: "text",
						text: "本日の残りのバスはありません",
						size: "md",
						weight: "bold",
						color: COLOR.text,
						wrap: true,
					},
				],
			},
			footer: footer(busStop.id),
		},
		quickReply: busStopQuickReply(stops),
	};
}

/** バス停一覧のカード。タップでそのバス停の番号を送る */
export function busStopListMessage(stops: BusStopSummary[]) {
	if (stops.length === 0) {
		return { type: "text", text: "バス停がまだ登録されていません" };
	}

	const shown = stops.slice(0, LIST_BUTTON_MAX);
	const rest = stops.length - shown.length;

	return {
		type: "flex",
		altText: truncate(
			`バス停番号を送ってください\n${stops.map((s) => `${s.id}: ${s.name}`).join("\n")}`,
			ALT_TEXT_MAX,
		),
		contents: {
			type: "bubble",
			header: {
				type: "box",
				layout: "vertical",
				backgroundColor: COLOR.headerBg,
				paddingAll: "16px",
				contents: [
					{ type: "text", text: "🚌 バス停一覧", size: "lg", weight: "bold", color: COLOR.text },
					{
						type: "text",
						text: "タップすると次のバスを表示します",
						size: "xs",
						color: COLOR.sub,
						wrap: true,
					},
				],
			},
			body: {
				type: "box",
				layout: "vertical",
				paddingAll: "12px",
				spacing: "sm",
				contents: [
					...shown.map((s) => ({
						type: "button",
						style: "secondary",
						height: "sm",
						action: {
							type: "message",
							label: truncate(`${s.id}. ${s.name}`, BUTTON_LABEL_MAX),
							text: String(s.id),
						},
					})),
					...(rest > 0
						? [{
							type: "text",
							text: `ほか ${rest} 件は番号を送ってください`,
							size: "xs",
							color: COLOR.sub,
							align: "center",
						}]
						: []),
				],
			},
		},
		quickReply: busStopQuickReply(stops),
	};
}

/** バス停が見つからないときのテキスト */
export function notFoundMessage(busStopId: number, stops: BusStopSummary[]) {
	return {
		type: "text",
		text: `${busStopId}番のバス停は見つかりませんでした。\n下のボタンか「一覧」からバス停を選んでください`,
		quickReply: busStopQuickReply(stops),
	};
}
