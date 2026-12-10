import { Request, Response } from "express"
import { ListHostBookingsQuery } from "../dtos/booking.dto.js";
import { 
    cancelBooking,
    createBookingOptimistically,
    createBookingPessimistically,
    listHostBookings,
} from "../services/booking.service.js";
import { sendSuccess } from "../utils/api-response.js";
import { badRequest } from "../utils/api-error.js";


export async function create(req: Request, res: Response){
    const result = await createBookingOptimistically(req.userId, req.body);
    sendSuccess(res, result, 201, "Booking created successfully");
}

export async function listBookings(req: Request, res: Response){
    const bookings = await listHostBookings(req.userId, req.query as ListHostBookingsQuery);
    sendSuccess(res, bookings);
}

export async function cancel(req: Request, res: Response){
    //console.log("params:", req.params, "body:", req.body, "query:", req.query);
    const { BookingId } = req.params;
    if(isNaN(Number(BookingId))){
        throw badRequest('Invalid booking ID');
    }
    const result = await cancelBooking(Number(BookingId), req.userId);
    sendSuccess(res, result, 200, "Booking cancelled successfully");
}
