import { z } from "zod";

const percentual = z.number({ error: "Informe um número" }).min(0, "Informe de 0 a 100").max(100, "Informe de 0 a 100");

export const novaLojaSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome").max(120),
  cnpj: z.string().regex(/^[0-9]{14}$/, "CNPJ inválido"),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("E-mail inválido")),
  telefone: z.string().regex(/^[0-9]{10,11}$/, "Telefone inválido"),
  cidade: z.string().trim().min(1, "Informe a cidade").max(120),
  comissaoPercentual: percentual,
});

export const statusLojaSchema = z.object({ status: z.enum(["ativo", "suspenso"]) });
export const comissaoLojaSchema = z.object({ comissaoPercentual: percentual });

export const configComissoesSchema = z.object({
  comissaoPadrao: percentual,
  taxaTransacaoCartao: percentual,
  remuneracaoEntregadorKm: z.object({
    seco: z.number().positive("Informe um valor maior que zero"),
    chuva: z.number().positive("Informe um valor maior que zero"),
  }).refine((r) => r.chuva >= r.seco, { message: "A tarifa de chuva deve ser maior ou igual à normal", path: ["chuva"] }),
});

export type NovaLoja = z.infer<typeof novaLojaSchema>;
export type ConfigComissoes = z.infer<typeof configComissoesSchema>;
