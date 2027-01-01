import type { IRequest } from "itty-router";
import { createDb, type Db } from "../db/client";
import { getAllBusStops, getUpcomingDepartures } from "../repository/timeTable";
import type { Env } from "../types";
import {
	busStopListMessage,
	departureMessage,
	noMoreBusMessage,
	notFoundMessage,
} from "../utils/lineMessages";
import { parseBusStopId } from "../utils/parseBusStopId";
import { getJSTTime } from "../utils/time";

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> | null {
	try {
		return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
	} catch {
		return null;
	}
}

/** crypto.subtle.verify で比較するのでタイミング攻撃に強い */
async function verifySignature(
	body: string,
	signature: string,
	secret: string,
): Promise<boolean> {
	const sig = base64ToBytes(signature);
	if (!sig) return false;
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey(
		"raw",
		enc.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["verify"],
	);
	return crypto.subtle.verify("HMAC", key, sig, enc.encode(body));
}

interface LineTextMessage {
	type: "text";
	text: string;
}

interface LineEvent {
	type: string;
	replyToken?: string;
	message?: LineTextMessage | { type: string };
}

type LineMessage = Record<string, unknown>;

async function sendReply(
	replyToken: string,
	message: LineMessage,
	accessToken: string,
): Promise<void> {
	const res = await fetch("https://api.line.me/v2/bot/message/reply", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${accessToken}`,
		},
		body: JSON.stringify({
			replyToken,
			messages: [message],
		}),
	});
	if (!res.ok) {
		// Workers のログで返信失敗を追えるようにする
		// oxlint-disable-next-line no-console
		console.error("LINE reply failed", res.status, await res.text());
	}
}

function isTextMessageEvent(
	event: LineEvent,
): event is LineEvent & { replyToken: string; message: LineTextMessage } {
	return event.type === "message"
		&& typeof event.replyToken === "string"
		&& event.message?.type === "text";
}

/** 次のバスのカードに並べる便数 (次の便 + その後) */
const UPCOMING_COUNT = 4;

async function buildReply(db: Db, text: string): Promise<LineMessage> {
	const busStopId = parseBusStopId(text);
	const stops = await getAllBusStops(db);

	if (busStopId === null) return busStopListMessage(stops);

	const busStop = stops.find((s) => s.id === busStopId);
	if (!busStop) return notFoundMessage(busStopId, stops);

	const now = getJSTTime();
	const departures = await getUpcomingDepartures(db, busStopId, now, UPCOMING_COUNT);
	return departures.length > 0
		? departureMessage(busStop, departures, now, stops)
		: noMoreBusMessage(busStop, now, stops);
}

export async function handleLine(req: IRequest, env: Env): Promise<Response> {
	const body = await req.text();
	const signature = req.headers.get("x-line-signature") ?? "";

	const valid = await verifySignature(body, signature, env.LINE_CHANNEL_SECRET);
	if (!valid) {
		return new Response("Invalid signature", { status: 401 });
	}

	let webhook: { events?: LineEvent[] };
	try {
		webhook = JSON.parse(body);
	} catch {
		return new Response("Bad Request", { status: 400 });
	}

	const db = createDb(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);

	for (const event of webhook.events ?? []) {
		if (!isTextMessageEvent(event)) continue;
		try {
			const message = await buildReply(db, event.message.text);
			await sendReply(event.replyToken, message, env.LINE_CHANNEL_ACCESS_TOKEN);
		} catch (e) {
			// 1 件の失敗 (DB / 返信 API の通信エラー) で他のイベントを止めず、LINE には 200 を返す
			// oxlint-disable-next-line no-console
			console.error("LINE event failed", e);
		}
	}

	// LINE expects 200 OK
	return new Response("OK");
}
