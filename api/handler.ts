// The protected preview has no live database routes.
import type { IncomingMessage, ServerResponse } from "node:http";
export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.statusCode = 403;
  res.end();
}
