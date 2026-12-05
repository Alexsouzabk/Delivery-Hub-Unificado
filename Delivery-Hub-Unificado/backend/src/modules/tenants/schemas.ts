import { z } from "zod";

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Mínimo de 3 caracteres")
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use apenas letras minúsculas, números e hífens");

export const createTenantSchema = z.object({
  tenantName: z.string().trim().min(2, "Informe o nome da conta").max(120),
  tenantSlug: slug,
  storeName: z.string().trim().min(2, "Informe o nome da loja").max(120),
  storeSlug: slug,
  ownerName: z.string().trim().min(2, "Informe o nome do proprietário").max(120),
  ownerEmail: z.string().trim().toLowerCase().max(254).pipe(z.email("E-mail inválido")),
  ownerPassword: z.string().min(12, "A senha inicial precisa ter 12+ caracteres").max(128),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
