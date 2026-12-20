import { type DbClient, getDbClient } from "./db-client.js";

export interface CreateBookingData {
    slotId: string;
    inviteeEmail: string;
    inviteeName: string;
    inviteeNotes?: string;
    hostId: number;
    eventTypeId: number;
}

export interface ListHostBookingsFilters {
    status?: string;
    from?: Date;
    to?: Date;
}

export async function createBooking(data: CreateBookingData, db?: DbClient) {
    const client = getDbClient(db);

    return client.booking.create({
        data: {
            ...data,
            status: 'CONFIRMED',
        },
        include: {
            slot: true,
        },
    });
}

export async function findBookingsByHost(
    hostId: number,
    filters: ListHostBookingsFilters = {},
    db?: DbClient,
) {
    const client = getDbClient(db);
    const slotStartAt: {gte?: Date; lte?: Date } = {};

    if(filters.from){
        slotStartAt.gte = filters.from;
    }
    if(filters.to){
        slotStartAt.lte = filters.to;
    }

    return client.booking.findMany({
        where: {
            hostId,
            ...(filters.status && { status: filters.status }),
            ...(Object.keys(slotStartAt).length>0 && {
                slot: { startAt: slotStartAt},
            })
        },
        include: {
            slot: true,
            eventType: {
                select: {
                    id: true,
                    title: true,
                    slug: true,
                    durationMinutes: true,
                },
            },
        },
        orderBy: {
            slot: {
                startAt: "asc",
            },
        },
    });
}

export async function findBookingById(bookingId: number, db?: DbClient) {
    const client = getDbClient(db);

    return client.booking.findUnique({
        where: {
            id: bookingId,
        },
        include: {
            slot: true,
            eventType: true,
            host: true,
        },
    });
}

export async function updateBookingCalendarDetails(
    bookingId: number,
    data: { meetLink: string; calendarEventId: string },
    db?: DbClient
){
    const client = getDbClient(db);

    return client.booking.update({
        where: {
            id: bookingId,
        },
        data: {
            meetLink: data.meetLink,
            calenderEventId: data.calendarEventId,
        },
    });
}