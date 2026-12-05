import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import App from "../delivery/App";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Brisa Delivery" }, { name: "description", content: "Cliente, restaurante, entregador e admin em uma só plataforma." }] }),
  component: () => (
    <ClientOnly fallback={<div className="min-h-screen bg-brisa-bg" />}>
      <App />
    </ClientOnly>
  ),
});
