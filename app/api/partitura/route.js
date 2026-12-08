import { NextResponse } from 'next/server';
import { createHmac } from 'crypto';

// Entrega a partitura a quem tem acesso à missa (administrador, amigo, músico escalado ou convidado).
// O banco confere o acesso e se a partitura é de uma música desta missa; depois o servidor
// baixa o arquivo com um acesso interno de 60 segundos (precisa de SUPABASE_JWT_SECRET na Vercel).
export const dynamic = 'force-dynamic';
const uuid = s => /^[0-9a-f-]{36}$/i.test(s || '');
const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

export async function GET(req) {
  const u = new URL(req.url);
  const m = u.searchParams.get('m'), e = u.searchParams.get('e'), p = u.searchParams.get('p');
  const t = u.searchParams.get('t'), c = u.searchParams.get('c');
  if ((!uuid(m) && !uuid(e)) || (m && !uuid(m)) || (e && !uuid(e)) || !uuid(p) || (t && !uuid(t)) || (c && !uuid(c))) return NextResponse.json({ erro: 'Pedido inválido' }, { status: 400 });
  const segredo = process.env.SUPABASE_JWT_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!segredo) return NextResponse.json({ erro: 'Servidor sem configuração das partituras' }, { status: 500 });

  // quem pede (administrador logado ou amigo) segue no cabeçalho; músico e convidado vão pelo link
  const auth = req.headers.get('authorization');
  const r = await fetch(`${url}/rest/v1/rpc/${e ? 'missa_evento_partitura_caminho' : 'missa_partitura_caminho'}`, {
    method: 'POST', cache: 'no-store',
    headers: { apikey: anon, Authorization: auth && /^Bearer /.test(auth) ? auth : `Bearer ${anon}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(e ? { p_evento: e, p_convite: c || null, p_partitura: p } : { p_missa: m, p_token: t || null, p_convite: c || null, p_partitura: p })
  });
  const caminho = r.ok ? await r.json() : null;
  if (!caminho || typeof caminho !== 'string' || !caminho.startsWith('missa/')) return NextResponse.json({ erro: 'Sem acesso a esta partitura' }, { status: 403 });

  const agora = Math.floor(Date.now() / 1000);
  const parte = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ role: 'authenticated', aud: 'authenticated', sub: '00000000-0000-0000-0000-000000000000', servico: 'true', iat: agora, exp: agora + 60 });
  const jwt = parte + '.' + createHmac('sha256', segredo).update(parte).digest('base64url');
  const arq = await fetch(`${url}/storage/v1/object/authenticated/partituras/${caminho}`, { headers: { apikey: anon, Authorization: `Bearer ${jwt}` }, cache: 'no-store' });
  if (!arq.ok) return NextResponse.json({ erro: 'Arquivo não encontrado' }, { status: 404 });
  return new NextResponse(arq.body, { headers: { 'Content-Type': arq.headers.get('content-type') || 'application/octet-stream', 'Cache-Control': 'private, no-store' } });
}
