import { boot } from "../server/boot";

const app = boot();

export default function handler(request: Request) {
  return app.fetch(request);
}
