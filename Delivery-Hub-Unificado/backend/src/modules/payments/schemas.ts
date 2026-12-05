import { z } from "zod";

export const paymentSettingsSchema = z.object({
  provider: z.enum(["none", "pix_direct", "manual"]),
  pixKey: z.string().trim().max(200).default(""),
  pixKeyType: z.enum(["", "cpf", "cnpj", "email", "phone", "random"]).default(""),
  externalAccountReference: z.string().trim().max(200).default(""),
}).superRefine((value, ctx) => {
  if (value.provider === "pix_direct" && (value.pixKey.length < 3 || !value.pixKeyType)) {
    ctx.addIssue({ code: "custom", path: ["pixKey"], message: "Informe a chave PIX e o tipo." });
  }
});

export const reconcilePaymentSchema = z.object({
  transactionId: z.uuid(),
  status: z.enum(["paid", "failed", "refunded", "cancelled"]),
  externalReference: z.string().trim().max(200).default(""),
});
