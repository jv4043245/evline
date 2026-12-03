import { json } from '../_lib/http.js';
import { photoOverrides, publishedParts } from '../_lib/lanheng-catalog.js';

export async function onRequest({request,env}) {
  if (request.method !== 'GET') return json({error:'Method not allowed'},{status:405,headers:{allow:'GET'}});
  // Only public catalog fields are stored in payload; the operator is never exposed.
  const [parts, overrides] = await Promise.all([publishedParts(env.DB),photoOverrides(env.DB)]);
  return json({ parts, photoOverrides:overrides },{headers:{'x-robots-tag':'noindex'}});
}
