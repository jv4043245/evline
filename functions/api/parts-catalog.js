import { json } from '../_lib/http.js';
import { publishedCatalog } from '../_lib/order-catalog.js';

export async function onRequestGet({env}) {
  const headers={'access-control-allow-origin':'*','x-robots-tag':'noindex'};
  return json({items:await publishedCatalog(env.DB)},{headers});
}
