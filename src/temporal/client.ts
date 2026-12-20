import { TEMPORAL_ENABLED, TEMPORAL_TASK_QUEUE } from "../config/env.js";
import { getTemporalClient } from "../config/temporal.js";
import { RegenerateHostSlotsInput } from "../services/slot.service.js";

async function startWorkflow(
    workflowName: string,
    workflowId: string,
    args: unknown[],
){
    if(!TEMPORAL_ENABLED){
        console.warn('[temporal]: Temporal is not enabled, skipping workflow start');
        return null;
    }

    try{
        const client = await Promise.race([
            getTemporalClient(),
            new Promise<never>((_,reject) => setTimeout(() => 
                reject(new Error('Temporal client connection timeout'))
                ,5000
            )),
        ]);

        const handle = await client.workflow.start(workflowName, {
            taskQueue: TEMPORAL_TASK_QUEUE,
            workflowId,
            args,
        });
        return handle.workflowId;
    }
    catch(err) {
        console.log(`[temporal]: Error starting workflow: ${workflowName} with id: ${workflowId}, error: ${args}`);
        return null;
    }
}

export async function startRegenerateHostSlotsWorkflow(input: RegenerateHostSlotsInput) {
    return startWorkflow(
        'regenerateHostSlotsWorkflow',
        `regenerate-host-slots-${input.hostId}-${Date.now()}`,
        [input]
    );
}

export async function startSendBookingConfirmationEmailWorkflow(bookingId: number) {
    return startWorkflow(
        'sendBookingConfirmationEmailWorkflow',
        `send-booking-confirmation-email-${bookingId}-${Date.now()}`,
        [bookingId]
    );   
}

export async function startSendBookingCancellationEmailWorkflow(bookingId: number) {
    return startWorkflow(
        'sendBookingCancellationEmailWorkflow',
        `send-booking-cancellation-email-${bookingId}-${Date.now()}`,
        [bookingId]
    );
}

export async function startCreateGoogleCalendarEventWorkflow(bookingId: number) {
    return startWorkflow(
        'createGoogleCalendarEventWorkflow',
        `create-google-calendar-event-${bookingId}-${Date.now()}`,
        [bookingId]
    );
}