import { createApiApp } from "./app";
import { createApiRuntime } from "./runtime";

const runtime = createApiRuntime();
const app = createApiApp(runtime);

export default app;
