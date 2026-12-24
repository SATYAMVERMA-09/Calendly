import { sendBookingCancellationEmail, sendBookingConfirmationEmail } from "../../mailer/booking.mailer.js";
import { updateBookingCalendarDetails } from "../../repositories/booking.repository.js";
import { createGoogleCalendarEvent, isProjectCalendarConfigured } from "../../services/google-calendar.service.js";
import { RegenerateHostSlotsInput, regenerateHostSlots as runSlotGeneration } from "../../services/slot.service.js";

export async function regenerateHostSlotsActivity(input: RegenerateHostSlotsInput) {
    await runSlotGeneration(input); //here actually the service function is called to regenerate the slots.
}

export async function sendBookingConfirmationEmailActivity(bookingId: number) {
    await sendBookingConfirmationEmail(bookingId);
}

export async function sendBookingCancellationEmailActivity(bookingId: number) {
    await sendBookingCancellationEmail(bookingId);
}

export async function createGoogleCalendarEventActivity(bookingId: number) {
    if(!await isProjectCalendarConfigured()){
        console.warn(`[temporal]: Google Calendar is not configured, skipping event creation for bookingId: ${bookingId}`);
        return;
    }

    const result = await createGoogleCalendarEvent(bookingId);

    await updateBookingCalendarDetails(bookingId, {
        meetLink: result.meetLink,
        calendarEventId: result.calendarEventId,
    });
}