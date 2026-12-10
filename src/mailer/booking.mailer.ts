import { findBookingById } from "../repositories/booking.repository.js";
import { sendEmail } from "../config/nodemailer.js";

export async function sendBookingConfirmationEmail(bookingId: number) {
    const booking = await findBookingById(bookingId);
    if(!booking || booking.status !== "CONFIRMED") return;

    const when = booking.slot.startAt.toUTCString();
    const till = booking.slot.endAt.toUTCString();
    await sendEmail(booking.inviteeEmail,`Booking Confirmation: ${bookingId}`,`
        <p>Dear ${booking.inviteeName},</p>
        <p>Your booking for ${booking.eventType.title} has been confirmed from ${when} to ${till}.</p>
        <p>Thank you for using our service!</p>
    `);
}
export async function sendBookingCancellationEmail(bookingId: number) {
    const booking = await findBookingById(bookingId);
    if(!booking || booking.status !== "CANCELLED") return;

    const when = booking.slot.startAt.toUTCString();
    const till = booking.slot.endAt.toUTCString();
    await sendEmail(booking.inviteeEmail,`Booking Cancellation: ${bookingId}`,`
        <p>Dear ${booking.inviteeName},</p>
        <p>Your booking for ${booking.eventType.title} has been cancelled from ${when} to ${till}.</p>
        <p>Thank you for using our service!</p>
    `);
}