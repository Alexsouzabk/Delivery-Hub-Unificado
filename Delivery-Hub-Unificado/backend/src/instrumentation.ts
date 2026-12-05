export async function register() {
  // Em produção, recusa iniciar se a conexão do app puder ignorar RLS.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production") {
    const { assertRlsSafe } = await import("@/db");
    await assertRlsSafe();
  }
}
