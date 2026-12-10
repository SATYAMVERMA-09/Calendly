import { prisma } from "../config/database.js";
import { type DbClient, getDbClient } from "./db-client.js";

export async function upsertGeneratedSlot(data: {
    hostId: number;
    eventTypeId: number;
    startAt: Date;
    endAt: Date;
}) {
    return prisma.slot.upsert({
        where: {
            eventTypeId_startAt_endAt: {
                eventTypeId: data.eventTypeId,
                startAt: data.startAt,
                endAt: data.endAt,
            },
        },
        create: {
            hostId: data.hostId,
            eventTypeId: data.eventTypeId,
            startAt: data.startAt,
            endAt: data.endAt,
            status: "AVAILABLE",
        },
        update: {
            status: "AVAILABLE",
        },
    });
}

export async function findBookedSlotsByHostInRange(hostId: number, startDate: Date, endDate: Date){
    return prisma.slot.findMany({
        where: {
            hostId,
            startAt: {
                gte: startDate,
                lte: endDate,
            },
            status: "BOOKED",
        }
    })
}

export async function findSlotsByEventTypeInRange(eventTypeId: number, startDate: Date, endDate: Date) {
    return prisma.slot.findMany({
        where: {
            eventTypeId,
            startAt: { gte: startDate, lte: endDate },
            status: { in: ["AVAILABLE", "BLOCKED"] },
        },
    });
}

export async function blockSlotsByIds(ids: string[]) {
    return prisma.slot.updateMany({
        where: { id: { in: ids } },
        data: { status: "BLOCKED" },
    });
}

export async function findSlotById(id: string, db?: DbClient) {
    const client = getDbClient(db);

    return client.slot.findUnique({
        where: { id },
    });
}

export async function markSlotBookedIfAvailable(id: string, db?: DbClient){
    const client = getDbClient(db);

    return client.slot.updateMany({
        where:{
            id,
            status: "AVAILABLE",
        },
        data: {
            status: "BOOKED",
        },
    });
}

export async function lockSlotForUpdate(id: string, db?: DbClient) {
    const client = getDbClient(db);

    return client.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM slots
        WHERE id = ${id}
        FOR UPDATE
    `;
}

export async function markSlotBooked(id: string, db?: DbClient) {
    const client = getDbClient(db);

    return client.slot.update({
        where: { id },
        data: {
            status: "BOOKED",
        },
    });
}

export async function markSlotsCancelledIfBooked(id: string, db?: DbClient) {
    const client = getDbClient(db);

    return client.slot.updateMany({
        where:{
            id,
            status: "BOOKED",
        },
        data: {
            status: "CANCELLED",
        },
    })
}