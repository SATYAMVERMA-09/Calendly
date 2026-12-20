import { DateTime } from 'luxon';
import { Slot } from '../../generated/prisma/client.js';
import { prisma } from '../config/database.js';
import { CreateBookingDto, ListHostBookingsQuery } from '../dtos/booking.dto.js';
import { createBooking, findBookingById, findBookingsByHost } from '../repositories/booking.repository.js';
import { findSlotById, lockSlotForUpdate, markSlotBooked, markSlotBookedIfAvailable, markSlotsCancelledIfBooked } from '../repositories/slot.repository.js';
import { startRegenerateHostSlotsWorkflow, startSendBookingConfirmationEmailWorkflow, startSendBookingCancellationEmailWorkflow, startCreateGoogleCalendarEventWorkflow } from '../temporal/client.js';
import { badRequest, forbidden, notFound } from '../utils/api-error.js';

async function triggerSlotRegen(hostId: number, slotStartAt: Date) {
    const date = slotStartAt.toISOString().split('T')[0];
    await startRegenerateHostSlotsWorkflow({
        hostId,
        from: date,
        to: date,
    })
    console.log(`[booking] Triggering slot regeneration for host ${hostId} on ${date}`);
}

function validateSlotForBooking(slot: Slot | null): Slot{
    if(!slot) {
        throw notFound('Slot not found');
    }
    if(slot.status !== 'AVAILABLE'){
        throw badRequest('Slot is not Available');
    }
    if (slot.startAt <= new Date()) {
        throw badRequest('Slot has already started');
    }
    return slot;
}

function formatBookingResponse(booking: {
    id: number;
    status: string;
    slot: {startAt: Date, endAt: Date};
}){
    return {
        booking: {
            id: booking.id,
            status: booking.status,
            startAt: booking.slot.startAt.toISOString(),
            endAt: booking.slot.endAt.toISOString(),
        },
    };
}

async function postBookingActions(hostId:number,booking: {
    id: number;
    status: string;
    slot: {startAt: Date, endAt: Date};
}){
    await triggerSlotRegen(hostId, booking.slot.startAt);
    await startSendBookingConfirmationEmailWorkflow(booking.id);
    await startCreateGoogleCalendarEventWorkflow(booking.id);
    return formatBookingResponse(booking);
}

export async function createBookingOptimistically(userId: number, dto: CreateBookingDto) {
    const booking = await prisma.$transaction(async (tx) => {
        const slot = validateSlotForBooking(await findSlotById(dto.slotId, tx));

        const updated = await markSlotBookedIfAvailable(dto.slotId, tx);

        if(updated.count !== 1){
            throw badRequest('Slot is not available');
        }
        return createBooking(
            {   
                slotId: dto.slotId,
                inviteeEmail: dto.inviteeEmail,
                inviteeName: dto.inviteeName,
                inviteeNotes: dto.inviteeNotes,
                hostId: userId,
                eventTypeId: slot.eventTypeId,
            },
            tx
        );
    });

    return await postBookingActions(userId, booking);
}

export async function createBookingPessimistically(userId: number, dto: CreateBookingDto) {

    const booking = await prisma.$transaction(
        async (tx) => {
            const locked = await lockSlotForUpdate(dto.slotId, tx);

            if (locked.length === 0) {
                throw notFound('Slot not found');
            }

            const slot = validateSlotForBooking(await findSlotById(dto.slotId, tx));

            await markSlotBooked(dto.slotId, tx);

            return createBooking(
                {
                    slotId: dto.slotId,
                    inviteeEmail: dto.inviteeEmail,
                    inviteeName: dto.inviteeName,
                    inviteeNotes: dto.inviteeNotes,
                    hostId: userId,
                    eventTypeId: slot.eventTypeId,
                },
                tx
            )
        }
    );
    return await postBookingActions(userId,booking);
}

export async function listHostBookings(hostId: number, filters: ListHostBookingsQuery) {

    const from = filters.from
        ? DateTime.fromISO(filters.from, { zone: "utc" }).startOf("day").toJSDate()
        :undefined;

    const to = filters.to
        ? DateTime.fromISO(filters.to, { zone: "utc" }).endOf("day").toJSDate()
        :undefined;

    const bookings = await findBookingsByHost(hostId, {
        status: filters.status,
        from,
        to, 
    });

    return bookings.map((booking) => ({
        id: booking.id,
        status: booking.status,
        inviteeEmail: booking.inviteeEmail,
        inviteeName: booking.inviteeName,
        inviteeNotes: booking.inviteeNotes,
        startAt: booking.slot.startAt.toISOString(),
        endAt: booking.slot.endAt.toISOString(),
        eventType: booking.eventType,
    }));
}

export async function cancelBooking(BookingId: number, hostId: number) {
    const booking = await findBookingById(BookingId);
    if (!booking) {
        throw notFound('Booking not found');
    }
    if (booking.hostId !== hostId) {
        throw forbidden('You are not the owner of this booking');
    }
    const cancelledBooking = await prisma.$transaction(async (tx) => {
        const updatedSlot = await markSlotsCancelledIfBooked(booking.slotId, tx);

        if (updatedSlot.count === 0) {
            throw badRequest('Slot is not booked');
        }

        return tx.booking.update({
            where: { id: booking.id },
            data: {
                status: 'CANCELLED',
                cancelledAt: new Date(),
            },
            include: {
                slot: true,
            },
        });
    });
    console.log(`[booking] Booking ${BookingId} cancelled by host ${hostId}`);
    await startSendBookingCancellationEmailWorkflow(booking.id);
    await triggerSlotRegen(hostId, cancelledBooking.slot.startAt);
    return formatBookingResponse(cancelledBooking);
}