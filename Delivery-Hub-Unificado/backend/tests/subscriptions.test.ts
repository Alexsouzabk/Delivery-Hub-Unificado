import { describe, expect, it } from "vitest";
import {
  assignSubscriptionSchema,
  createSubscriptionPlanSchema,
  createPlatformChargeSchema,
  settlePlatformChargeSchema,
} from "@/modules/subscriptions/schemas";

describe("assinaturas e monetização", () => {
  it("valida um plano com mensalidade e comissão", () => {
    const result = createSubscriptionPlanSchema.safeParse({
      name: "Profissional",
      slug: "profissional",
      description: "Plano operacional",
      monthlyFee: "99.90",
      commissionPercent: "2.50",
      trialDays: 14,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.deliveryFeePercent).toBe("0");
      expect(result.data.usesPlatformCouriers).toBe(false);
    }
  });

  it("valida o percentual separado da taxa de entrega e o tipo de frota", () => {
    const result = createSubscriptionPlanSchema.safeParse({
      name: "Simples",
      slug: "simples",
      monthlyFee: "50.00",
      commissionPercent: "5",
      deliveryFeePercent: "10",
      usesPlatformCouriers: "false",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.deliveryFeePercent).toBe("10");
      expect(result.data.usesPlatformCouriers).toBe(false);
    }
  });

  it("impede comissão fora do intervalo permitido", () => {
    const result = createSubscriptionPlanSchema.safeParse({
      name: "Inválido",
      slug: "invalido",
      monthlyFee: "10.00",
      commissionPercent: "101",
      trialDays: 0,
    });
    expect(result.success).toBe(false);
  });

  it("valida atribuição de assinatura", () => {
    const result = assignSubscriptionSchema.safeParse({
      tenantId: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e201",
      planId: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e202",
      status: "active",
      periodDays: 30,
    });
    expect(result.success).toBe(true);
  });

  it("valida criação e baixa de cobrança", () => {
    const charge = createPlatformChargeSchema.safeParse({
      subscriptionId: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e203",
      type: "manual",
      amount: "25.50",
      dueDate: "2026-12-31",
      description: "Ajuste operacional",
      grossAmount: "",
    });
    const settle = settlePlatformChargeSchema.safeParse({
      chargeId: "0199ab70-2c5e-7aa5-9c3f-3d91a6f4e204",
      status: "paid",
      externalReference: "PIX-1",
    });
    expect(charge.success).toBe(true);
    expect(settle.success).toBe(true);
  });
});
