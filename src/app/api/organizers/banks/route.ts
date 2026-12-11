import { NextResponse } from "next/server";

export async function GET() {
  const paystackKey = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackKey) {
    return NextResponse.json({ banks: [] });
  }

  try {
    const res = await fetch("https://api.paystack.co/bank?country=nigeria&perPage=100&use_cursor=false", {
      headers: { Authorization: `Bearer ${paystackKey}` },
      next: { revalidate: 3600 }, // cache for 1 hour
    });
    const data = await res.json();
    if (!res.ok || !data.status) {
      return NextResponse.json({ banks: [] });
    }
    const banks = (data.data as Array<{ name: string; code: string }>).map(
      (b) => ({ name: b.name, code: b.code })
    );
    return NextResponse.json({ banks });
  } catch {
    return NextResponse.json({ banks: [] });
  }
}
