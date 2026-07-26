// lib/google.ts
// Thin, dependency-free helpers for the Google OAuth + Calendar API flow
// (plain fetch -- no googleapis SDK needed for this read-only use).
//
// Scope is calendar.readonly: we only ever READ the user's events, never
// write. The refresh token obtained here is the long-lived credential;
// it's stored server-side (see the google_calendar_connections table) and
// exchanged for a short-lived access token on each events fetch.

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CALENDAR_EVENTS_URL =
  'https://www.googleapis.com/calendar/v3/calendars/primary/events';

// Read-only calendar scope.
export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

// Builds the Google consent-screen URL the user is redirected to.
// access_type=offline + prompt=consent are what make Google return a
// refresh_token (without them you only get a short-lived access token).
// `state` is an opaque anti-CSRF value we verify on the callback.
export function buildGoogleAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: requireEnv('GOOGLE_CLIENT_ID'),
    redirect_uri: requireEnv('GOOGLE_REDIRECT_URI'),
    response_type: 'code',
    scope: `${GOOGLE_CALENDAR_SCOPE} openid email`,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

// Exchanges the one-time auth code (from the callback) for tokens.
export async function exchangeCodeForTokens(code: string): Promise<GoogleTokenResponse> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: requireEnv('GOOGLE_CLIENT_ID'),
      client_secret: requireEnv('GOOGLE_CLIENT_SECRET'),
      redirect_uri: requireEnv('GOOGLE_REDIRECT_URI'),
      grant_type: 'authorization_code',
    }),
  });
  return res.json();
}

// Exchanges a stored refresh_token for a fresh short-lived access_token.
// Called on every events fetch -- we never persist access tokens.
export async function refreshAccessToken(refreshToken: string): Promise<string | null> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: requireEnv('GOOGLE_CLIENT_ID'),
      client_secret: requireEnv('GOOGLE_CLIENT_SECRET'),
      grant_type: 'refresh_token',
    }),
  });
  const data = (await res.json()) as GoogleTokenResponse;
  return data.access_token ?? null;
}

// Pulls the email out of the OpenID id_token (a JWT). We only need it to
// show "Connected as you@gmail.com" on the settings page -- so we just
// base64-decode the payload; no signature verification needed since the
// token came straight from Google's token endpoint over TLS.
export function emailFromIdToken(idToken: string | undefined): string | null {
  if (!idToken) return null;
  try {
    const payload = idToken.split('.')[1];
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof json.email === 'string' ? json.email : null;
  } catch {
    return null;
  }
}

// A normalized calendar event for the UI.
export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  start: string; // ISO or date string
  isAllDay: boolean;
  htmlLink: string | null;
}

interface RawGoogleEvent {
  id: string;
  summary?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
}

// Fetches the user's primary-calendar events between two instants,
// normalized and sorted. All-day events use `date`; timed events use
// `dateTime`.
export async function fetchCalendarEvents(
  accessToken: string,
  timeMin: Date,
  timeMax: Date
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: 'true', // expand recurring events into instances
    orderBy: 'startTime',
    maxResults: '50',
  });
  const res = await fetch(`${CALENDAR_EVENTS_URL}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    console.error('Google Calendar events fetch failed:', res.status, await res.text());
    return [];
  }
  const data = (await res.json()) as { items?: RawGoogleEvent[] };
  return (data.items ?? []).map((e) => ({
    id: e.id,
    summary: e.summary ?? '(no title)',
    start: e.start?.dateTime ?? e.start?.date ?? '',
    isAllDay: !e.start?.dateTime,
    htmlLink: e.htmlLink ?? null,
  }));
}
