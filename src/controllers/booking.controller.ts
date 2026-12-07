import { Request, Response } from "express"
import { ListHostBookingsQuery } from "../dtos/booking.dto.js";
import { 
    createBookingOptimistically,
    createBookingPessimistically,
    listHostBookings,
} from "../services/booking.service.js";
import { sendSuccess } from "../utils/api-response.js";


export async function create(req: Request, res: Response){
    const result = await createBookingOptimistically(req.userId, req.body);
    sendSuccess(res, result, 201, "Booking created successfully");
}

export async function listBookings(req: Request, res: Response){
    const bookings = await listHostBookings(req.userId, req.query as ListHostBookingsQuery);
    sendSuccess(res, bookings);
}
