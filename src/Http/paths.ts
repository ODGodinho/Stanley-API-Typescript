/**
 * Paths of the health procedures. Shared because two files have to agree on them and nothing else
 * would force them to: the route that declares them, and the access-log filter that keeps probe
 * traffic out of the log.
 */
export const healthPath = "/health";

export const healthLivePath = "/health/live";
