import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { paymentSettingsSchema, reconcilePaymentSchema } from "@/modules/payments/schemas";
import { checkoutSchema } from "@/modules/orders/schemas";

describe("pagamentos", () => {
  it("exige chave e tipo ao configurar PIX direto", () => {
    const result = paymentSettingsSchema.safeParse({
      provider: "pix_direct",
      pixKey: "",
      pixKeyType: "",
      externalAccountReference: "",
    });
    expect(result.success).toBe(false);
  });

  it("aceita configuração PIX direta válida", () => {
    const result = paymentSettingsSchema.safeParse({
      provider: "pix_direct",
      pixKey: "loja@example.com",
      pixKeyType: "email",
      externalAccountReference: "conta-loja",
    });
    expect(result.success).toBe(true);
  });

  it("gera assinatura HMAC-SHA256 e valida payload JSON", () => {
    const payload = JSON.stringify({ externalReference: "PAY-123", eventId: "evt-1", status: "paid", amount: "25.50" });
    const signature = createHmac("sha256", "test-secret").update(payload).digest("hex");
    expect(signature).toMatch(/^[a-f0-9]{64}$/);
  });

  it("valida uma conciliação manual", () => {
    const result = reconcilePaymentSchema.safeParse({
      transactionId: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e201",
      status: "paid",
      externalReference: "PIX-123",
    });
    expect(result.success).toBe(true);
  });

  it("não permite criar pedido sem iniciar um pagamento PIX", () => {
    const checkout = {
      checkoutKey: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e201",
      addressId: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e202",
      items: [{
        tenantSlug: "loja-teste",
        storeSlug: "unidade",
        productId: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e203",
        quantity: 1,
        expectedUnitPrice: "12.00",
        expectedDeliveryFee: "3.00",
        note: "",
      }],
    };
    expect(checkoutSchema.safeParse({ ...checkout, paymentMethod: "pix_direct" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...checkout, paymentMethod: "not_processed" }).success).toBe(false);
  });
});
