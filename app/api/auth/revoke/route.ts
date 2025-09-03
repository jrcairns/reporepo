import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
    const { token } = await req.json();
    const client_id = process.env.GITHUB_CLIENT_ID!;
    const client_secret = process.env.GITHUB_CLIENT_SECRET!;

    const basic = "Basic " + Buffer.from(`${client_id}:${client_secret}`).toString("base64");

    try {
        await fetch(`https://api.github.com/applications/${client_id}/grant`, {
            method: "DELETE",
            headers: {
                Accept: "application/vnd.github+json",
                "Content-Type": "application/json",
                Authorization: basic,
            },
            body: JSON.stringify({ access_token: token }),
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ success: false }, { status: 500 });
    }
}
