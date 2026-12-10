import { sendBookingCancellationEmail, sendBookingConfirmationEmail } from "../../mailer/booking.mailer.js";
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