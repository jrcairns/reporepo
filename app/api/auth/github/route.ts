import { NextRequest, NextResponse } from 'next/server';

const CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID!;
const CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET!;

export async function POST(request: NextRequest) {
    try {
        const { code, code_verifier } = await request.json();

        if (!code || !code_verifier) {
            return NextResponse.json(
                { error: 'Missing code or code_verifier' },
                { status: 400 }
            );
        }

        const response = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                client_id: CLIENT_ID,
                client_secret: CLIENT_SECRET,
                grant_type: 'authorization_code',
                code,
                code_verifier,
            }),
        });

        const data = await response.json();

        if (data.error) {
            return NextResponse.json(
                { error: data.error_description || data.error },
                { status: 400 }
            );
        }

        return NextResponse.json(data);
    } catch (error) {
        console.error('GitHub OAuth error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
} 