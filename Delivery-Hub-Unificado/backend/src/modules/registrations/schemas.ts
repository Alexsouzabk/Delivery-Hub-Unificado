import { z } from "zod";

const commonFields = {
  name: z.string().trim().min(2, "Informe seu nome").max(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("E-mail inválido")),
  phone: z.string().trim().min(8, "Informe um telefone válido").max(40),
  city: z.string().trim().min(2, "Informe sua cidade").max(100),
};

export const partnerRegistrationSchema = z.discriminatedUnion("kind", [
  z.object({
    ...commonFields,
    kind: z.literal("courier"),
    vehicle: z.enum(["bicicleta", "moto", "carro", "outro"], { error: "Selecione seu veículo" }),
  }),
  z.object({
    ...commonFields,
    kind: z.literal("business"),
    businessName: z.string().trim().min(2, "Informe o nome da empresa").max(120),
  }),
]);

export const partnerRegistrationStatusSchema = z.object({
  requestId: z.uuid(),
  status: z.enum(["pending", "contacted", "rejected"]),
});

export type PartnerRegistrationInput = z.infer<typeof partnerRegistrationSchema>;
