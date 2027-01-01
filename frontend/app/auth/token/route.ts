import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

async function client() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
  });
}

export async function GET() {
  const supabase = await client();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: { session } } = await supabase.auth.getSession();
  if (!user || !session) return NextResponse.json({ error: "signed out" }, { status: 401 });
  return NextResponse.json(
    { token: session.access_token, user: user.id, api: process.env.NEXT_PUBLIC_API_URL },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE() {
  const supabase = await client();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
