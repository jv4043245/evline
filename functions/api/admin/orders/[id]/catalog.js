import { json, readPayload } from '../../../../_lib/http.js';
import { adminUser, unauthorized } from '../../../../_lib/auth.js';
import { loadCatalog, saveCatalog } from '../../../../_lib/order-catalog.js';

export async function onRequestGet({env,request,params}) {
  if (!adminUser(request,env)) return unauthorized();
  return json(await loadCatalog(env.DB,params.id));
}

export async function onRequestPut({env,request,params}) {
  const actor=adminUser(request,env);
  if (!actor) return unauthorized();
  return json(await saveCatalog(env.DB,params.id,actor.id,await readPayload(request)));
}
