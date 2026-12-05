import { z } from "zod";

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Use ao menos 2 caracteres")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letras minúsculas, números e hífens");

export const productSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]).transform((value) => value || null),
  categoryId: z.uuid("Selecione uma categoria habilitada"),
  name: z.string().trim().min(2).max(120),
  slug,
  description: z.string().trim().max(1000),
  price: z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/, "Informe um preço válido"),
  preparationTimeMinutes: z.coerce.number().int().min(1).max(180),
  imageUrl: z
    .union([z.literal(""), z.url().refine((value) => new URL(value).protocol === "https:", "A imagem deve usar HTTPS")])
    .transform((value) => value || null),
  isAvailable: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export type ProductInput = z.infer<typeof productSchema>;
