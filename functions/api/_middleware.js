import { withApiSecurityHeaders } from "../../shared/security-headers.js";

export async function onRequest(context) {
  const response = await context.next();
  return withApiSecurityHeaders(context.request, response);
}
