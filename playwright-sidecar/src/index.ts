import { createSidecarServer } from "./server.js";

const port = Number(process.env.PORT ?? process.env.SIDECAR_PORT ?? 32123);
const host = process.env.HOST ?? "127.0.0.1";

const server = createSidecarServer();

server.listen(port, host, () => {
  console.log(`Openmation Playwright sidecar listening on http://${host}:${port}`);
});
