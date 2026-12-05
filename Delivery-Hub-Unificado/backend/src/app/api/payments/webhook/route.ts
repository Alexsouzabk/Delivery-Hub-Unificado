import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { withRls } from "@/db";
import { notifications, orders, paymentTransactions } from "@/db/schema";

function validSignature(secret: string, payload: string, signature: string) {
  const expected = createHmac("sha256", secret).update(payload).digest();
  const supplied = Buffer.from(signature.replace(/^sha256=/, ""), "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(request: NextRequest) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook de pagamento não configurado." }, { status: 503 });
  const payload = await request.text();
  const signature = request.headers.get("x-webhook-signature") ?? "";
  if (!validSignature(secret, payload, signature)) return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });

  let body: { externalReference?: string; eventId?: string; status?: "paid" | "failed" | "refunded"; amount?: string };
  try {
    body = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }
  if (!body.externalReference || !body.eventId || !body.status) {
    return NextResponse.json({ error: "Referência, evento e situação são obrigatórios." }, { status: 400 });
  }
  const result = await withRls({ scope: "platform", userId: "00000000-0000-0000-0000-000000000000" }, async (tx) => {
    const [transaction] = await tx.select().from(paymentTransactions).where(and(
      eq(paymentTransactions.externalReference, body.externalReference!),
      sql`${paymentTransactions.status} <> 'cancelled'`,
    )).for("update").limit(1);
    if (!transaction) return null;
    const [existingEvent] = await tx.select({ id: paymentTransactions.id }).from(paymentTransactions).where(and(
      eq(paymentTransactions.tenantId, transaction.tenantId),
      eq(paymentTransactions.storeId, transaction.storeId),
      eq(paymentTransactions.webhookEventId, body.eventId!),
    )).limit(1);
    if (existingEvent) return transaction;
    if (body.amount && !Number.isFinite(Number(body.amount))) return null;
    if (body.amount && Math.abs(Number(transaction.amount) - Number(body.amount)) > 0.001) return null;

    const reconciledAt = body.status === "paid" ? new Date() : null;
    const [updated] = await tx.update(paymentTransactions).set({
      status: body.status,
      webhookEventId: body.eventId!,
      reconciledAt,
      reconciledByUserId: null,
      updatedAt: new Date(),
      metadata: { source: "webhook", eventId: body.eventId },
    }).where(eq(paymentTransactions.id, transaction.id)).returning({ id: paymentTransactions.id });
    if (updated && transaction.orderId) {
      const [order] = await tx.update(orders).set({
        paymentStatus: body.status === "paid" ? "paid" : body.status === "failed" ? "failed" : "refunded",
        updatedAt: new Date(),
      }).where(and(
        eq(orders.id, transaction.orderId),
        eq(orders.tenantId, transaction.tenantId),
        eq(orders.storeId, transaction.storeId),
      )).returning({ id: orders.id, publicNumber: orders.publicNumber });
      if (body.status === "paid" && transaction.status !== "paid" && order) {
        await tx.insert(notifications).values({
          tenantId: transaction.tenantId,
          storeId: transaction.storeId,
          orderId: order.id,
          title: `Novo pedido ${order.publicNumber}`,
          body: "Pagamento confirmado. O pedido está liberado para a cozinha.",
        });
      }
    }
    return updated ?? null;
  });
  if (!result) return NextResponse.json({ error: "Transação não encontrada ou valor inconsistente." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
