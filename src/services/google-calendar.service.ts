import { google } from "googleapis";
import { GOOGLE_CALENDLY_ID, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, GOOGLE_REFRESH_TOKEN, GOOGLE_SENDER_EMAIL } from "../config/env.js";
import { findBookingById } from "../repositories/booking.repository.js";
import { notFound } from "../utils/api-error.js";
import { getCachedValue, setCachedValue } from "../config/redis.js";

const SCOPES = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/userinfo.email',
];

const GOOGLE_REFRESH_TOKEN_KEY = "google-calendar:refresh-token";
const GOOGLE_ACCOUNT_EMAIL_KEY = "google-calendar:account-email";

function isGoogleOAuthConfigured(): boolean {
    return !!(
        GOOGLE_CLIENT_ID && 
        GOOGLE_CLIENT_SECRET && 
        GOOGLE_REDIRECT_URI
    );
}

async function getGoogleRefreshToken(): Promise<string> {
    return await getCachedValue(GOOGLE_REFRESH_TOKEN_KEY) ?? GOOGLE_REFRESH_TOKEN;
}

export async function isProjectCalendarConfigured(): Promise<boolean> {
    return isGoogleOAuthConfigured() && !!await getGoogleRefreshToken();
}

export function getGoogleOauthClient(): InstanceType<typeof google.auth.OAuth2> {
    if(!isGoogleOAuthConfigured()) {
        throw new Error('Google Project Calendar is not configured.');
    }

    return new google.auth.OAuth2(
        GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET,
        GOOGLE_REDIRECT_URI
    )
}

export function getSetupAuthUrl() {
    const client = getGoogleOauthClient();

    return client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: SCOPES,
        state: 'setup'
    });
}

export async function exchangeSetupCode(code: string){
    const client = getGoogleOauthClient();

    const { tokens } = await client.getToken(code);

    if(!tokens.refresh_token){
        throw new Error('No refresh token found');
    }

    client.setCredentials(tokens);

    const oauth2 = google.oauth2({
        auth: client,
        version: 'v2'
    }); // using this oauth2 object we can get the user's info

    const { data } = await oauth2.userinfo.get();

    const email = data.email ?? GOOGLE_SENDER_EMAIL;
    const [refreshTokenStored, accountEmailStored] = await Promise.all([
        setCachedValue(GOOGLE_REFRESH_TOKEN_KEY, tokens.refresh_token),
        setCachedValue(GOOGLE_ACCOUNT_EMAIL_KEY, email),
    ]);

    return {
        refreshToken: tokens.refresh_token,
        email,
        cacheStored: {
            refreshToken: refreshTokenStored,
            accountEmail: accountEmailStored,
        },
    }
}

export async function getGoogleCalendarClient(): Promise<InstanceType<typeof google.auth.OAuth2>> {
    const refreshToken = await getGoogleRefreshToken();
    if(!isGoogleOAuthConfigured() || !refreshToken) {
        throw new Error('Google Project Calendar is not configured.');
    }

    const client = getGoogleOauthClient();
    client.setCredentials({
        refresh_token: refreshToken
    });

    return client;
}

export async function createGoogleCalendarEvent(bookingId: number){
    const booking = await findBookingById(bookingId);

    if(!booking || booking.status !== 'CONFIRMED'){
        throw notFound('Booking not found or not confirmed');
    }

    const client = await getGoogleCalendarClient();

    const calendar = google.calendar({
        version: 'v3',
        auth: client
    })

    const event = await calendar.events.insert({
        calendarId: GOOGLE_CALENDLY_ID,
        conferenceDataVersion: 1,
        sendUpdates: 'all',
        requestBody: {
            summary: `${booking.eventType.title} with ${booking.host.name} is confirmed`,
            description: [
                booking.eventType.description,
                booking.inviteeNotes ? `Invitee Notes: ${booking.inviteeNotes}` : '',
            ].join('\n\n'),
            start: {
                dateTime: booking.slot.startAt.toISOString(),
                timeZone: booking.host.timezone,
            },
            end: {
                dateTime: booking.slot.endAt.toISOString(),
                timeZone: booking.host.timezone,
            },
            attendees: [
                {email: booking.host.email, displayName: booking.host.name},
                {email: booking.inviteeEmail, displayName: booking.inviteeName},
            ],
            conferenceData: {
                createRequest: {
                    requestId: `booking.id.toString()`,
                    conferenceSolutionKey: {
                        type: 'hangoutsMeet',
                    }
                }
            }
        }
    });

    const meetLink = event.data.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri ??
    event.data.hangoutLink ?? null;

    if(!event.data.id || !meetLink){
        throw new Error('Failed to create Google Calendar event');
    }

    return {
        meetLink,
        calendarEventId: event.data.id,
    }
}