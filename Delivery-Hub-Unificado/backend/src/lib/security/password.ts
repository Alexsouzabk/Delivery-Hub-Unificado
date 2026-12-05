import { hash, verify } from "@node-rs/argon2";

// Argon2id (padrão do pacote). Parâmetros explícitos para que mudanças futuras sejam deliberadas.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

let dummyHash: Promise<string> | undefined;

/**
 * Verifica a senha. Quando o usuário não existe (hash ausente) ainda executa uma verificação
 * contra um hash descartável, para que o tempo de resposta não revele se o e-mail existe.
 */
export async function verifyPassword(storedHash: string | null | undefined, password: string): Promise<boolean> {
  if (!storedHash) {
    dummyHash ??= hashPassword("senha-descartavel-para-igualar-tempo");
    await verify(await dummyHash, password).catch(() => false);
    return false;
  }
  try {
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}
