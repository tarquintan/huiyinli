import { Hono } from "hono";

const app = new Hono();

app.get("/", (c) => {
  return c.text("Hello Hono!");
});

app.get("/api/health", (c) => {
  return c.json({
    success: true,
    name: "回音里社区",
    status: "healthy",
    timestamp: Date.now(),
  });
});

export default app;
