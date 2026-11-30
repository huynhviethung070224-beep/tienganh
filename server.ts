import { Hono } from "hono";
import { boot } from "./server/boot";

const app = boot();

export default app;
export { Hono };
