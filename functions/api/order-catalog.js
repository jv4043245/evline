import {catalog} from '../_lib/order-catalog.js';
import {json} from '../_lib/http.js';
export async function onRequestGet({env}){
  return json(await catalog(env.DB),{headers:{'cache-control':'public, max-age=60, s-maxage=180'}});
}
