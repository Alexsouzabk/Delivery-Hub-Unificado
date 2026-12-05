import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CUSTOMER_SESSION_COOKIE, validateCustomerSession } from "./session";

export const getCustomerContext = cache(async () => {
  const token = (await cookies()).get(CUSTOMER_SESSION_COOKIE)?.value;
  return token ? validateCustomerSession(token) : null;
});

export async function requireCustomer() {
  const customer = await getCustomerContext();
  if (!customer) redirect("/marketplace/login");
  return customer;
}
