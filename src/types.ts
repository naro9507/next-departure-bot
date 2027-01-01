export interface Env {
	TURSO_DATABASE_URL: string;
	TURSO_AUTH_TOKEN: string;
	LINE_CHANNEL_SECRET: string;
	LINE_CHANNEL_ACCESS_TOKEN: string;
	/** 空 (未設定) なら Alexa のアプリケーション ID を検証しない */
	ALEXA_APP_ID?: string;
	ADMIN_API_TOKEN: string;
}
