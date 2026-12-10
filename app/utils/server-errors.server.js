const DATABASE_ERRORS = {
  P1000: "Database authentication failed. Check database credentials.",
  P1001: "Database server is unreachable.",
  P1002: "Database connection timed out.",
  P1012: "Database configuration is invalid or missing.",
  P2021: "Database table is missing. Apply the checked-in migrations.",
  P2022: "Database column is missing. Apply the checked-in migrations.",
  P2028: "Database transaction failed or timed out.",
  ONBOARDING_CLIENT_OUTDATED: "Prisma Client is missing onboarding models. Run prisma generate and restart.",
};

export function logServerError(operation, error, request) {
  const code = typeof error?.code === "string" ? error.code : undefined;
  const frames = typeof error?.stack === "string"
    ? error.stack.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 8)
    : [];
  // Do not log query strings, request headers, database URLs, or ORM query values.
  console.error("[Server] Operation failed", {
    operation,
    name: error?.name || "UnknownError",
    code,
    reason: DATABASE_ERRORS[code] || "See the operation and stack frames for the failing server code.",
    ...(request ? { method: request.method, path: new URL(request.url).pathname } : {}),
    frames,
  });
}
