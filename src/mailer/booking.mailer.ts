import { findBookingById } from "../repositories/booking.repository.js";
import { sendEmail } from "../config/nodemailer.js";

export async function sendBookingConfirmationEmail(bookingId: number) {
    const booking = await findBookingById(bookingId);
    if(!booking || booking.status !== "CONFIRMED") return;

    const when = booking.slot.startAt.toUTCString();

    await sendEmail(booking.inviteeEmail,`Booking Confirmation: ${bookingId}`,`
        <p>Dear ${booking.inviteeName},</p>
        <p>Your booking for ${booking.eventType.title} has been confirmed for ${when}.</p>
        <p>Thank you for using our service!</p>
    `);
}