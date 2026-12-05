import { describe, expect, it } from "vitest";
import { partnerRegistrationSchema } from "@/modules/registrations/schemas";

describe("solicitações de cadastro de parceiros", () => {
  const common = {
    name: "Ana da Silva",
    email: " ANA@EXEMPLO.COM ",
    phone: "11999999999",
    city: "Campinas, SP",
  };

  it("normaliza e-mail e aceita os campos do cadastro de motoboy", () => {
    const result = partnerRegistrationSchema.safeParse({ ...common, kind: "courier", vehicle: "moto" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("ana@exemplo.com");
  });

  it("exige veículo para motoboy e nome da empresa para empresa", () => {
    expect(partnerRegistrationSchema.safeParse({ ...common, kind: "courier" }).success).toBe(false);
    expect(partnerRegistrationSchema.safeParse({ ...common, kind: "business" }).success).toBe(false);
    expect(partnerRegistrationSchema.safeParse({ ...common, kind: "business", businessName: "Mercado Central" }).success).toBe(true);
  });
});
