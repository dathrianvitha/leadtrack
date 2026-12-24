import { app } from "./http.ts";
import { open } from "./db.ts";
const port = Number(process.env.PORT || 4173);
app(open()).listen(port, "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + port),
);
