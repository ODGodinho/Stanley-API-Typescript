import { HttpException } from "@odg/http";
import httpStatus from "http-status";

/** A dependency the process needs (database, downstream service) is not answering right now. */
export class ServiceUnavailableException extends HttpException {

    public readonly statusCode = httpStatus.SERVICE_UNAVAILABLE;

    public constructor(message: string, previous?: unknown) {
        super(message, previous, httpStatus["503_NAME"]);
    }

}
