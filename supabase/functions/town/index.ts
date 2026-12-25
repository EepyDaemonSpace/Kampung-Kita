/**
 * The server's town (ADR-0006): the rules are in rules.js, built from the game's own source; this only checks who is
 * asking and reads and writes their row. Deploy:
 *   npx vite build -c vite.server.config.ts
 *   npx supabase functions deploy town
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleSync } from './rules.js';

const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const MAX_BODY = 1_000_000;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  if (req.method !== 'POST') return answer({ status: 'bad_request' }, 405);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: auth } = await db.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '');
  if (!auth.user) return answer({ status: 'bad_request' }, 401);

  const body = await req.text();
  if (body.length > MAX_BODY) return answer({ status: 'bad_request' }, 413);
  let request;
  try {
    request = JSON.parse(body);
  } catch {
    return answer({ status: 'bad_request' }, 400);
  }

  const id = auth.user.id;
  // accounts made after this moment start a new town instead of bringing one; unset, every first save is accepted
  const cutoff = Date.parse(Deno.env.get('TOWN_FRESH_AFTER') ?? '');
  const who = { guest: auth.user.is_anonymous === true, fresh: Date.parse(auth.user.created_at) > cutoff };
  // one retry: if another request wrote first, this one reads again and is answered as stale
  for (let attempt = 0; attempt < 2; attempt++) {
    const read = await db.from('towns').select('town, revision, at, zone, undo, device, seq').eq('user_id', id).maybeSingle();
    if (read.error) return answer({ status: 'bad_request' }, 500);
    // a player from before the server town may have an online save further on than this device's: start from that one
    if (!read.data && !who.fresh && request.save) {
      const old = await db.from('game_saves').select('save_data').eq('user_id', id).maybeSingle();
      if (old.data && (old.data.save_data?.state?.xp ?? 0) > (request.save?.state?.xp ?? 0)) request.save = old.data.save_data;
    }
    const { reply, row } = handleSync(read.data, request, Date.now(), who);
    if (!row) return answer(reply);
    const values = { ...row, updated_at: new Date().toISOString() };
    const write = read.data
      ? await db.from('towns').update(values).eq('user_id', id).eq('revision', read.data.revision).select('user_id')
      : await db.from('towns').insert({ user_id: id, ...values }).select('user_id');
    if (!write.error && write.data?.length) return answer(reply);
  }
  return answer({ status: 'bad_request' }, 409);
});
