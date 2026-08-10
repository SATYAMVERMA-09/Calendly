import { SLOT_GENERATION_DAYS } from "../config/env.js";
import { findActiveRulesByUser, findExceptionByUserInRange} from "../repositories/availability.repository.js";
import { findActiveEventTypesByHost } from "../repositories/event-type.repository.js";
import { findBookedSlotsByHostInRange } from "../repositories/slot.repository.js";
import { getById as getUserById } from "../repositories/user.repository.js";
import { DateTime } from "luxon";
import { applyExceptionForDate, overlapsBooked, splitIntoSlots, TimeWindow, windowsForWeekdayRule } from "./slot-generation.service.js";
import { prisma } from "../config/database.js";

export interface RegenerateHostSlotsInput {
    hostId: number;
    from?: string;
    to?: string;
}
export async function regenerateHostSlots(input: RegenerateHostSlotsInput) {
    const host = await getUserById(input.hostId);
    if(!host)return;

    const from = input.from
    ? DateTime.fromISO(input.from, { zone: "utc" }).startOf("day")
    : DateTime.now().startOf("day").toUTC();
    
    const to = input.to
    ? DateTime.fromISO(input.to, { zone: "utc" }).endOf("day")
    : from.plus({ days: SLOT_GENERATION_DAYS }).toUTC().endOf("day");

    const [rules, exceptions, eventTypes, bookedSlots] = await Promise.all([
        findActiveRulesByUser(host.id),
        findExceptionByUserInRange(host.id, from.toJSDate(), to.toJSDate()),
        findActiveEventTypesByHost(host.id),
        findBookedSlotsByHostInRange(host.id, from.toJSDate(), to.toJSDate())
    ]);

    const bookedWindows: TimeWindow[] = bookedSlots.map((slot) => ({
        start: DateTime.fromJSDate(slot.startAt, { zone: "utc" }),
        end: DateTime.fromJSDate(slot.endAt, { zone: "utc" }),
    }));

    // Precompute maps to avoid repeated filtering inside the per-day loop
    const exceptionsByDate = new Map<string, typeof exceptions[number][]>();
    for (const ex of exceptions) {
        const key = DateTime.fromJSDate(ex.date, { zone: "utc" }).toISODate()!;
        const arr = exceptionsByDate.get(key) ?? [];
        arr.push(ex);
        exceptionsByDate.set(key, arr);
    }

    // Key rules by Luxon weekday (1-7) so lookups using `DateTime.weekday` work directly
    const rulesByWeekday = new Map<number, typeof rules[number][]>();
    for (const rule of rules) {
        const key = rule.weekday === 0 ? 7 : rule.weekday;
        const arr = rulesByWeekday.get(key) ?? [];
        arr.push(rule);
        rulesByWeekday.set(key, arr);
    }

    const now = DateTime.utc();

    for (const eventType of eventTypes) {
        const generatedValidSlotKeys = new Set<string>();
        const upsertPromises: Promise<any>[] = [];

        for (let cursor = from; cursor.toMillis() <= to.toMillis(); cursor = cursor.plus({ days: 1 })) {
            const dateKey = cursor.toISODate()!;

            const dayExceptions = exceptionsByDate.get(dateKey) ?? [];
            const dayExceptionsWithTimeZone = dayExceptions.map((ex) => ({
                type: ex.type,
                startTime: ex.startTime,
                endTime: ex.endTime,
                timeZone: ex.timezone,
            }));

            let windows: TimeWindow[] = [];

            // Only consider rules for this weekday
            const weekdayRules = rulesByWeekday.get(cursor.weekday) ?? [];
            for (const rule of weekdayRules) {
                windows.push(...windowsForWeekdayRule(cursor, rule.weekday, rule.startTime, rule.endTime, rule.timezone));
            }
            windows = applyExceptionForDate(cursor, windows, dayExceptionsWithTimeZone);

            const slots = splitIntoSlots(
                windows,
                eventType.durationMinutes,
                eventType.bufferBeforeMinutes,
                eventType.bufferAfterMinutes,
            ).filter(
                (slot) => slot.start > now && !overlapsBooked(slot, bookedWindows, eventType.bufferBeforeMinutes, eventType.bufferAfterMinutes)
            );

            for (const slot of slots) {
                const startAt = slot.start.toUTC().toJSDate();
                const endAt = slot.end.toUTC().toJSDate();

                const key = `${eventType.id}|${startAt.toISOString()}|${endAt.toISOString()}`;
                generatedValidSlotKeys.add(key);

                upsertPromises.push(
                    prisma.slot.upsert({
                        where: {
                            eventTypeId_startAt_endAt: {
                                eventTypeId: eventType.id,
                                startAt,
                                endAt,
                            },
                        },
                        create: {
                            hostId: input.hostId,
                            eventTypeId: eventType.id,
                            startAt,
                            endAt,
                            status: "AVAILABLE",
                        },
                        update: {
                            status: "AVAILABLE",
                        },
                    })
                );
            }
        }

        // Await batched upserts for this eventType
        if (upsertPromises.length) await Promise.all(upsertPromises);

        const futureSlots = await prisma.slot.findMany({
            where: {
                eventTypeId: eventType.id,
                startAt: { gte: from.toJSDate(), lte: to.toJSDate() },
                status: { in: ["AVAILABLE", "BLOCKED"] },
            },
        });

        const idsToBlock: string[] = [];
        for (const slot of futureSlots) {
            const key = `${eventType.id}|${slot.startAt.toISOString()}|${slot.endAt.toISOString()}`;
            if (!generatedValidSlotKeys.has(key)) idsToBlock.push(slot.id);
        }

        if (idsToBlock.length > 0) {
            await prisma.slot.updateMany({
                where: { id: { in: idsToBlock } },
                data: { status: "BLOCKED" },
            });
        }
    }
}