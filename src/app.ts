import express, { Express } from 'express';
import { userRouter } from './routers/user.router.js';
import { eventTypeRouter } from './routers/event-type.router.js';
import { availabilityRouter } from './routers/availability.router.js';
import { publicEventRouter } from './routers/public-event.router.js';
import { bookingRouter } from './routers/booking.router.js';
import { errorHandler } from './middleware/error-handler.js';
import { routeNotFound } from './middleware/route-not-found.js';
import { googleIntegrationRouter } from './routers/google.router.js';

const app: Express = express();

app.use(express.json());
app.use(express.text());
app.use(express.urlencoded());

app.get('/health',(_req,res)=>{
        res.json({
            status: "ok!",
            timestamp: new Date().toISOString()
        })
})

app.use('/api/users', userRouter);
app.use('/api/event-types', eventTypeRouter);
app.use('/api/availability', availabilityRouter);
app.use('/api/public', publicEventRouter);
app.use('/api/bookings', bookingRouter);
app.use('/api/integrations/google', googleIntegrationRouter);

app.use(routeNotFound);
app.use(errorHandler);
export { app };