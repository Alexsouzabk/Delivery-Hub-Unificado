import "dotenv/config";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import { hashPassword } from "@/lib/security/password";
import { PERMISSIONS, SYSTEM_ROLES } from "@/lib/permissions/catalog";
import * as s from "./schema";

const env = z
  .object({
    DATABASE_ADMIN_URL: z.string().min(1),
    SEED_ADMIN_EMAIL: z.email(),
    SEED_ADMIN_NAME: z.string().min(2),
    SEED_ADMIN_PASSWORD: z.string().min(12, "SEED_ADMIN_PASSWORD precisa ter 12+ caracteres"),
  })
  .parse(process.env);

const pool = new Pool({ connectionString: env.DATABASE_ADMIN_URL, max: 1 });
const db = drizzle(pool);

try {
  await db.transaction(async (tx) => {
    // Permissões
    for (const [key, description] of Object.entries(PERMISSIONS)) {
      await tx.insert(s.permissions).values({ key, description }).onConflictDoUpdate({
        target: s.permissions.key,
        set: { description },
      });
    }
    const permRows = await tx.select().from(s.permissions);
    const permId = new Map(permRows.map((p) => [p.key, p.id]));
    await tx
      .insert(s.categories)
      .values([
        { name: "Hambúrgueres", slug: "hamburgueres" },
        { name: "Pizzas", slug: "pizzas" },
        { name: "Comida brasileira", slug: "comida-brasileira" },
        { name: "Japonesa", slug: "japonesa" },
        { name: "Açaí e sobremesas", slug: "acai-e-sobremesas" },
        { name: "Bebidas", slug: "bebidas" },
      ])
      .onConflictDoNothing();
    const defaultPlans = [
      {
        name: "Simples",
        slug: "simples",
        description: "Motoboy próprio: 5% do subtotal e 10% da taxa de entrega para DeliveryHub; 90% da taxa de entrega para o motoboy.",
        monthlyFee: "50.00",
        commissionPercent: "5.00",
        deliveryFeePercent: "10.00",
        usesPlatformCouriers: false,
      },
      {
        name: "Avançado",
        slug: "avancado",
        description: "Motoboy DeliveryHub: mensalidade R$ 100,00 e 5% do subtotal dos produtos para DeliveryHub.",
        monthlyFee: "100.00",
        commissionPercent: "5.00",
        deliveryFeePercent: "0.00",
        usesPlatformCouriers: true,
      },
    ];
    for (const plan of defaultPlans) {
      await tx.insert(s.subscriptionPlans).values(plan).onConflictDoNothing();
      await tx.update(s.subscriptionPlans).set({
        ...plan,
        updatedAt: new Date(),
      }).where(eq(s.subscriptionPlans.slug, plan.slug));
    }

    // Papéis de sistema e seus vínculos (sincroniza: remove o que saiu do catálogo)
    for (const role of SYSTEM_ROLES) {
      const [row] = await tx
        .insert(s.roles)
        .values({ key: role.key, name: role.name, scope: role.scope, isSystem: true })
        .onConflictDoUpdate({ target: s.roles.key, set: { name: role.name, scope: role.scope } })
        .returning({ id: s.roles.id });
      if (!row) throw new Error(`Falha ao gravar papel ${role.key}`);
      await tx.delete(s.rolePermissions).where(eq(s.rolePermissions.roleId, row.id));
      const links = role.permissions.map((p) => ({ roleId: row.id, permissionId: permId.get(p)! }));
      if (links.length) await tx.insert(s.rolePermissions).values(links);
    }

    // Primeiro administrador da plataforma (idempotente)
    const email = env.SEED_ADMIN_EMAIL.toLowerCase();
    const [existing] = await tx.select({ id: s.users.id }).from(s.users).where(sql`lower(${s.users.email}) = ${email}`);
    let userId = existing?.id;
    if (!userId) {
      const [created] = await tx
        .insert(s.users)
        .values({ email, name: env.SEED_ADMIN_NAME, passwordHash: await hashPassword(env.SEED_ADMIN_PASSWORD) })
        .returning({ id: s.users.id });
      userId = created!.id;
      console.log(`Administrador criado: ${email}`);
    } else {
      console.log(`Administrador já existe: ${email} (senha não alterada)`);
    }
    const [adminRole] = await tx.select({ id: s.roles.id }).from(s.roles).where(eq(s.roles.key, "platform_admin"));
    await tx.insert(s.userRoles).values({ userId, roleId: adminRole!.id }).onConflictDoNothing();
  });
  console.log("Seed concluído.");
} finally {
  await pool.end();
}
