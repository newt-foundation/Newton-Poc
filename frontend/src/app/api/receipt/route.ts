import { NextRequest, NextResponse } from "next/server";

const RPC_URL = process.env.SEPOLIA_ALCHEMY_URL!;

export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get("hash");
  if (!hash) return NextResponse.json({ error: "Missing hash" }, { status: 400 });

  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_getTransactionReceipt",
        params: [hash],
      }),
    });

    const json = await res.json();
    // json.result is null if pending, or the receipt object if confirmed
    return NextResponse.json({ receipt: json.result ?? null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "RPC error" },
      { status: 500 }
    );
  }
}
