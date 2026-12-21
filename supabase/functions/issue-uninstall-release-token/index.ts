import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401, headers: corsHeaders });

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401, headers: corsHeaders });

  const { student_user_id } = await req.json();
  if (typeof student_user_id !== 'string') {
    return new Response(JSON.stringify({ message: 'student_user_id is required' }), { status: 400, headers: corsHeaders });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: activeLocks, error: activeLockError } = await admin
    .from('trusted_control_authorizations')
    .select('controller_user_id,status')
    .eq('student_user_id', student_user_id)
    .in('status', ['ACTIVE', 'CONTROLLER_OFFLINE', 'SYNC_PENDING']);
  if (activeLockError) {
    return new Response(JSON.stringify({ message: 'Unable to verify Trusted Control authorization' }), { status: 403, headers: corsHeaders });
  }

  const activeLock = activeLocks?.[0];
  if (activeLocks && activeLocks.length > 1) {
    return new Response(JSON.stringify({ message: 'Unable to resolve Trusted Control authorization' }), { status: 403, headers: corsHeaders });
  }
  if (activeLock && activeLock.controller_user_id !== user.id) {
    return new Response(JSON.stringify({ message: 'Uninstall Protection is locked by your Trusted Controller.' }), { status: 403, headers: corsHeaders });
  }
  if (!activeLock && student_user_id !== user.id) {
    return new Response(JSON.stringify({ message: 'Release authorization does not match the authenticated user.' }), { status: 403, headers: corsHeaders });
  }

  const privateKeyPem = Deno.env.get('UNINSTALL_RELEASE_PRIVATE_KEY');
  if (!privateKeyPem) {
    return new Response(JSON.stringify({ message: 'Release-token signing key is not configured' }), { status: 500, headers: corsHeaders });
  }

  const pemBody = privateKeyPem
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');
  const der = Uint8Array.from(atob(pemBody), (char) => char.charCodeAt(0));
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const nowSec = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({
    sub: student_user_id,
    iss: 'study-sakha',
    aud: 'uninstall-release',
    typ: 'uninstall-release',
    iat: nowSec,
    exp: nowSec + 120,
    jti: crypto.randomUUID(),
  });
  const b64url = (bytes: Uint8Array | ArrayBuffer) => {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let binary = '';
    for (const byte of data) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const payloadBytes = new TextEncoder().encode(payload);
  const payloadB64 = b64url(payloadBytes);
  const signed = new Uint8Array(await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    payloadBytes,
  ));

  const derSignature = signed.length === 64
    ? p1363ToDer(signed)
    : signed;
  const signedReleaseToken = `${payloadB64}.${b64url(derSignature)}`;
  return new Response(JSON.stringify({ signedReleaseToken }), { headers: corsHeaders });
});

function p1363ToDer(signature: Uint8Array): Uint8Array {
  const encodeInteger = (bytes: Uint8Array) => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start++;
    let content = bytes.slice(start);
    if ((content[0] & 0x80) !== 0) content = Uint8Array.of(0, ...content);
    return Uint8Array.of(0x02, content.length, ...content);
  };
  const r = encodeInteger(signature.slice(0, 32));
  const s = encodeInteger(signature.slice(32, 64));
  const sequence = Uint8Array.of(...r, ...s);
  const length = sequence.length < 128
    ? Uint8Array.of(sequence.length)
    : Uint8Array.of(0x81, sequence.length);
  return Uint8Array.of(0x30, ...length, ...sequence);
}
