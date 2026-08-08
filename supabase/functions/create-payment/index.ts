// create-payment — Edge Function (Deno)
//
// Sécurité :
//  - exécutée côté serveur avec la clé service_role (injectée par Supabase, jamais exposée au client) ;
//  - vérifie que l'appelant est authentifié et propriétaire de la demande ;
//  - idempotente : une même (request_id, clé d'idempotence) ne crée qu'un seul paiement ;
//  - toutes les mutations sont tracées dans audit_logs via la fonction SQL audit_log().
//
// Déploiement : supabase functions deploy create-payment --no-verify-jwt
// (l'authentification est vérifiée manuellement dans le code, pas par le JWT gateway)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_METHODS = ['airtel_money', 'moov_money', 'cash'] as const;
type Method = (typeof ALLOWED_METHODS)[number];

const PAYABLE_STATUSES = ['submitted', 'quoted', 'accepted', 'assigned', 'in_progress'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  try {
    // 1. Authentification manuelle
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'AUTH_REQUIRED' }, 401);
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData.user) return json({ error: 'AUTH_REQUIRED' }, 401);
    const user = userData.user;

    // 2. Validation des entrées
    const body = await req.json().catch(() => ({}));
    const { requestId, method, idempotencyKey } = body as {
      requestId?: string;
      method?: string;
      idempotencyKey?: string;
    };
    if (!requestId || typeof requestId !== 'string') return json({ error: 'INVALID_INPUT' }, 400);
    if (!method || !(ALLOWED_METHODS as readonly string[]).includes(method)) {
      return json({ error: 'INVALID_METHOD' }, 400);
    }
    if (!idempotencyKey || typeof idempotencyKey !== 'string' || idempotencyKey.length < 8) {
      return json({ error: 'INVALID_IDEMPOTENCY_KEY' }, 400);
    }

    // 3. La demande doit appartenir à l'utilisateur et être payable
    const { data: request, error: reqErr } = await supabase
      .from('service_requests')
      .select('id, customer_id, status, quoted_amount, services(base_price)')
      .eq('id', requestId)
      .maybeSingle();
    if (reqErr || !request) return json({ error: 'REQUEST_NOT_FOUND' }, 404);
    if (request.customer_id !== user.id) return json({ error: 'NOT_OWNER' }, 403);
    if (!PAYABLE_STATUSES.includes(request.status)) {
      return json({ error: 'INVALID_STATUS' }, 409);
    }

    // 3bis. Le montant est toujours déterminé côté serveur (jamais fourni par le client)
    const finalAmount =
      request.quoted_amount ?? (request.services as { base_price?: number } | null)?.base_price ?? null;
    if (!finalAmount || finalAmount <= 0) return json({ error: 'INVALID_AMOUNT' }, 400);

    // 4. Idempotence : retourne le paiement existant si la clé a déjà été traitée
    const { data: existing } = await supabase
      .from('payments')
      .select('*')
      .eq('request_id', requestId)
      .eq('provider_reference', idempotencyKey)
      .maybeSingle();
    if (existing) return json({ payment_id: existing.id, reference: existing.provider_reference, status: existing.status, reused: true });

    // 5. Création du paiement (service_role contourne la RLS, contrôle fait manuellement)
    const { data: payment, error: insErr } = await supabase
      .from('payments')
      .insert({
        request_id: requestId,
        customer_id: user.id,
        amount: finalAmount,
        method,
        status: 'pending',
        provider_reference: idempotencyKey,
      })
      .select()
      .single();
    if (insErr) {
      // Concurrence : une autre requête a peut-être déjà créé le paiement
      const { data: raced } = await supabase
        .from('payments')
        .select('*')
        .eq('request_id', requestId)
        .eq('provider_reference', idempotencyKey)
        .maybeSingle();
      if (raced) return json({ payment_id: raced.id, reference: raced.provider_reference, status: raced.status, reused: true });
      throw insErr;
    }

    // 6. Audit (service_role contourne la RLS, acteur renseigné explicitement)
    await supabase.from('audit_logs').insert({
      actor_id: user.id,
      action: 'payment_initiate',
      entity: 'payments',
      entity_id: payment.id,
      metadata: { method, amount: finalAmount, request_id: requestId },
    });

    return json({ payment_id: payment.id, reference: idempotencyKey, status: payment.status });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'INTERNAL_ERROR' }, 500);
  }
});
