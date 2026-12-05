import { z } from "zod";

export const customerRegisterSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome").max(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("E-mail inválido")),
  phone: z.string().trim().max(40).transform((value) => value || null),
  password: z.string().min(12, "A senha precisa ter ao menos 12 caracteres").max(128),
});

export const customerLoginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("E-mail inválido")),
  password: z.string().min(1, "Informe a senha").max(128),
});

export const customerAddressSchema = z.object({
  label: z.string().trim().min(2).max(40),
  postalCode: z.string().trim().min(5).max(20),
  street: z.string().trim().min(2).max(180),
  number: z.string().trim().min(1).max(30),
  complement: z.string().trim().max(120).transform((value) => value || null),
  neighborhood: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(80),
  reference: z.string().trim().max(200).transform((value) => value || null),
  isDefault: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export type CustomerAddressInput = z.infer<typeof customerAddressSchema>;
