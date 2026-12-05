import { createHash, randomBytes } from "node:crypto";

/** Token opaco de sessão (256 bits). Só o hash SHA-256 vai para o banco. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
