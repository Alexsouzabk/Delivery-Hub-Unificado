"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getRequestMeta } from "@/modules/audit/request";
import { requireCustomer } from "./context";
import {
  customerAddressSchema,
  customerLoginSchema,
  customerRegisterSchema,
} from "./schemas";
import { addCustomerAddress, deleteCustomerAddress, loginCustomer, registerCustomer } from "./service";
import { CUSTOMER_SESSION_COOKIE, revokeCustomerSession } from "./session";

export interface CustomerActionState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const result: Record<string, string> = {};
  for (const issue of issues) result[String(issue.path[0])] ??= issue.message;
  return result;
}

function setSessionCookie(token: string, expiresAt: Date) {
  return cookies().then((jar) => jar.set(CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  }));
}

export async function registerCustomerAction(_prev: CustomerActionState, formData: FormData): Promise<CustomerActionState> {
  const parsed = customerRegisterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  let session: { token: string; expiresAt: Date };
  try {
    session = await registerCustomer(parsed.data, await getRequestMeta());
  } catch (error) {
    if (error instanceof ConflictError) return { error: error.message };
    console.error("registerCustomerAction falhou", error);
    return { error: "Não foi possível criar a conta. Tente novamente." };
  }
  await setSessionCookie(session.token, session.expiresAt);
  redirect("/marketplace/conta");
}

export async function loginCustomerAction(_prev: CustomerActionState, formData: FormData): Promise<CustomerActionState> {
  const parsed = customerLoginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Informe um e-mail e uma senha válidos." };
  let result;
  try {
    result = await loginCustomer(parsed.data, await getRequestMeta());
  } catch (error) {
    console.error("loginCustomerAction falhou", error);
    return { error: "Não foi possível entrar agora. Tente novamente." };
  }
  if (!result.ok) {
    if (result.reason === "rate_limited") {
      const minutes = Math.ceil((result.retryAfterSeconds ?? 60) / 60);
      return { error: `Muitas tentativas. Tente novamente em cerca de ${minutes} min.` };
    }
    if (result.reason === "unavailable") return { error: "Serviço temporariamente indisponível. Tente novamente." };
    return { error: "E-mail ou senha incorretos." };
  }
  await setSessionCookie(result.token, result.expiresAt);
  redirect("/marketplace/conta");
}

export async function logoutCustomerAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (token) await revokeCustomerSession(token);
  jar.delete(CUSTOMER_SESSION_COOKIE);
  redirect("/marketplace");
}

export async function addCustomerAddressAction(_prev: CustomerActionState, formData: FormData): Promise<CustomerActionState> {
  const customer = await requireCustomer();
  const parsed = customerAddressSchema.safeParse({
    ...Object.fromEntries(formData),
    isDefault: formData.get("isDefault") === "on" ? "true" : "false",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await addCustomerAddress(customer, parsed.data, await getRequestMeta());
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: "Você não pode alterar este endereço." };
    if (error instanceof ConflictError) return { error: error.message };
    console.error("addCustomerAddressAction falhou", error);
    return { error: "Não foi possível salvar o endereço. Tente novamente." };
  }
  revalidatePath("/marketplace/conta");
  return { ok: true };
}

export async function deleteCustomerAddressAction(formData: FormData): Promise<void> {
  const customer = await requireCustomer();
  const id = formData.get("addressId");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Identificador de endereço inválido.");
  try {
    await deleteCustomerAddress(customer, id, await getRequestMeta());
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ForbiddenError) throw error;
    console.error("deleteCustomerAddressAction falhou", error);
    throw new Error("Não foi possível excluir o endereço.");
  }
  revalidatePath("/marketplace/conta");
}
