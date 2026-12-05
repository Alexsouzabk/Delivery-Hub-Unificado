import { NextResponse, type NextRequest } from "next/server";

// Verificação rápida de presença do cookie. A validação real da sessão e as permissões
// acontecem no servidor (getAuthContext) em cada layout, action e route handler.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("dh_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/loja/:path*"] };
