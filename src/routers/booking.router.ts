import { Router } from "express";
import { cancel, create, listBookings } from "../controllers/booking.controller.js";
import { createBookingSchema, listHostBookingsQuerySchema } from "../dtos/booking.dto.js";
import { requireUserId } from "../middleware/require-user-id.js";
import { validate, validateQuery } from "../middleware/validate.js";

export const bookingRouter: Router = Router();

bookingRouter.use(requireUserId);

bookingRouter.get("/",validateQuery(listHostBookingsQuerySchema),listBookings);
bookingRouter.post("/", validate(createBookingSchema), create);

bookingRouter.delete("/:BookingId", cancel);
