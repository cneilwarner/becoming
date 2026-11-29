export { auth as proxy } from "@/auth";

export const config = {
  matcher: ["/((?!api/auth|api/ingest|signin|_next/static|_next/image|favicon.ico).*)"],
};
