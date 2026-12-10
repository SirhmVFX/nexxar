import { NextResponse } from "next/server";
import { cookies } from "next/headers";

const SESSION_COOKIE = "__session";

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  return NextResponse.json({ success: true });
}
