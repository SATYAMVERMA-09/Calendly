import { Response, Request } from "express";
import { badRequest } from "../utils/api-error.js";
import { exchangeSetupCode } from "../services/google-calendar.service.js";

export const setupGoogleCallback = async (req: Request, res: Response) => {
    const code  = req.query.code as string | undefined;

    if(!code){
        throw badRequest("No code provided");
    }

    const { refreshToken, email, cacheStored } = await exchangeSetupCode(code);

    res.status(200).json({
        success: true,
        data: {
            refreshToken,
            email,
            cacheStored,
        }
    })
}