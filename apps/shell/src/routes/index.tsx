import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: HomePage, // 当 URL 为 / 时渲染 HomePage
});

function HomePage() {
  return (
    <main>
      <h1>欢迎来到回音里</h1>

      <p>一句动态，几声回音。</p>
    </main>
  );
}
