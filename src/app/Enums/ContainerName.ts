export enum ContainerName {
    "Logger" = "logger",
    "ConsoleLogger" = "console.logger",
    "JSONLoggerPlugin" = "json.logger.plugin",
    "ProcessKernel" = "process.kernel",
    "Kernel" = "kernel",
    "Container" = "container",
    "Config" = "config",
    "Database" = "database",
    "DatabasePool" = "database.pool",

    // HTTP
    "HttpServer" = "http.server",

    // Database
    "DatabaseSeeder" = "database.seeder",

    // Services
    "HealthService" = "health.service",

    // Request: bound only in the RequestContainer each request lives inside
    "Request" = "request",
    "RequestId" = "request.id",
}
