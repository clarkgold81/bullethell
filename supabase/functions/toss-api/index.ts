import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { publicEncrypt, constants, randomBytes, createDecipheriv } from 'node:crypto';
import { Buffer } from 'node:buffer';

// Toss Public Key (From docs)
const TOSS_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAoVdxG0Qi9pip46Jw9ImSlPVD8+L2mM47ey6EZna7D7utgNdh8Tzkjrm1Yl4h6kPJrhdWvMIJGS51+6dh041IXcJEoUquNblUEqAUXBYwQM8PdfnS12SjlvZrP4q6whBE7IV1SEIBJP0gSK5/8Iu+uld2ctJiU4p8uswL2bCPGWdvVPltxAg6hfAG/ImRUKPRewQsFhkFvqIDCpO6aeaR10q6wwENZltlJeeRnl02VWSneRmPqqypqCxz0Y+yWCYtsA+ngfZmwRMaFkXcWjaWnvSqqV33OAsrQkvuBHWoEEkvQ0P08+h9Fy2+FhY9TeuukQ2CVFz5YyOhp25QtWyQI+IaDKk+hLxJ1APR0c3tmV0ANEIjO6HhJIdu2KQKtgFppvqSrZp2OKtI8EZgVbWuho50xvlaPGzWoMi9HSCb+8ARamlOpesxHH3O0cTRUnft2Zk1FHQb2Pidb2z5onMEnzP2xpTqAIVQyb6nMac9tof5NFxwR/c4pmci+1n8GFJIFN18j2XGad1mNyio/R8LabqnzNwJC6VPnZJz5/pDUIk9yKNOY0KJe64SRiL0a4SNMohtyj6QlA/3SGxaEXb8UHpophv4G9wN1CgfyUamsRqp8zo5qDxBvlaIlfkqJvYPkltj7/23FHDjPi8q8UkSiAeu7IV5FTfB5KsiN8+sGSMCAwEAAQ==
-----END PUBLIC KEY-----`;

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        const { action, ...params } = await req.json();

        // 1. Session Key Generation
        if (action === 'generate-session-key') {
            const sessionId = crypto.randomUUID();
            const secretKey = randomBytes(32).toString('base64');
            const iv = randomBytes(12).toString('base64');

            const sessionAesKey = `AES_GCM$${secretKey}$${iv}`;

            const encryptedBuffer = publicEncrypt(
                {
                    key: TOSS_PUBLIC_KEY_PEM,
                    padding: constants.RSA_PKCS1_OAEP_PADDING,
                    oaepHash: 'sha1'
                },
                Buffer.from(sessionAesKey)
            );

            const encryptedSessionAesKey = encryptedBuffer.toString('base64');
            const sessionKey = `v1$${sessionId}$${encryptedSessionAesKey}`;

            // Store in DB (TTL logic should be applied via Supabase policies or cron if mostly unused)
            const { error } = await supabase
                .from('toss_auth_sessions')
                .insert({ session_id: sessionId, secret_key: secretKey, iv: iv });

            if (error) throw error;

            return new Response(JSON.stringify({ sessionKey, sessionId }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        // 2. Decrypt Result
        if (action === 'decrypt-result') {
            const { sessionId, encryptedData } = params;
            if (!sessionId || !encryptedData) throw new Error('Missing params');

            // Fetch keys
            const { data, error } = await supabase
                .from('toss_auth_sessions')
                .select('secret_key, iv')
                .eq('session_id', sessionId)
                .single();

            if (error || !data) throw new Error('Session not found');

            const secretKey = Buffer.from(data.secret_key, 'base64');
            const iv = Buffer.from(data.iv, 'base64');
            const encryptedBuffer = Buffer.from(encryptedData, 'base64');

            // Decrypt AES-GCM
            // Tag is usually appended at the end or passed separately.
            // Java's Cipher usually handles GCM by expecting tag at the end.
            // Node's createDecipheriv with GCM needs authTag set.
            // Usually, the last 16 bytes are the auth tag.
            const authTagLength = 16;
            const authTag = encryptedBuffer.subarray(encryptedBuffer.length - authTagLength);
            const ciphertext = encryptedBuffer.subarray(0, encryptedBuffer.length - authTagLength);

            const decipher = createDecipheriv('aes-256-gcm', secretKey, iv);
            decipher.setAuthTag(authTag);

            let decrypted = decipher.update(ciphertext);
            decrypted = Buffer.concat([decrypted, decipher.final()]);

            const resultString = decrypted.toString('utf8');
            let resultJson;
            try {
                resultJson = JSON.parse(resultString);
            } catch (e) {
                resultJson = resultString;
            }

            // Clean up session (Replay Protection)
            await supabase.from('toss_auth_sessions').delete().eq('session_id', sessionId);

            return new Response(JSON.stringify({ success: true, data: resultJson }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        // 3. OAuth Token Exchange (appLogin support)
        if (action === 'exchange-token') {
            const { authorizationCode } = params;
            if (!authorizationCode) throw new Error('Missing authorizationCode');

            // Toss-provided Client Credentials (should be Environment Variables for security)
            const CLIENT_ID = Deno.env.get('TOSS_CLIENT_ID');
            const CLIENT_SECRET = Deno.env.get('TOSS_CLIENT_SECRET');

            if (!CLIENT_ID || !CLIENT_SECRET) {
                throw new Error('Server misconfiguration: Client ID/Secret missing');
            }

            // Call Toss API
            const tokenRes = await fetch(
                'https://api-partner.toss.im/api-partner/v1/apps-in-toss/user/oauth2/generate-token',
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        grantType: 'AUTHORIZATION_CODE',
                        clientId: CLIENT_ID,
                        clientSecret: CLIENT_SECRET,
                        code: authorizationCode
                    })
                }
            );

            if (!tokenRes.ok) {
                const errText = await tokenRes.text();
                throw new Error(`Token exchange failed: ${errText}`);
            }

            const tokenData = await tokenRes.json();

            // Note: You should handle token storage or return limited info to client here.
            // Returning full tokens to client is acceptable if client stores them appropriately,
            // but ideally session management is done via cookies or custom JWT.
            // For this game, we pass it back so client can use it or store as needed.

            return new Response(JSON.stringify({ success: true, data: tokenData }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        return new Response('Invalid action', { status: 400, headers: corsHeaders });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
    }
});
