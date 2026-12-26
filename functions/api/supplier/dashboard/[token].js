import {cashRates} from "../../../_lib/cash-rates.js";
import {quoteOrder} from "../../../_lib/supplier-portal.js";
import {serveMedia} from "../../../_lib/supplier-media.js";
import {json,readPayload} from "../../../_lib/http.js";
import {dashboardSupplier,dashboard,room,sendRoom,markRead} from "../../../_lib/supplier-hub.js";

export async function onRequest({env,params,request}){
  try {
    const s=await dashboardSupplier(env,params.token);
    const query=new URL(request.url).searchParams;
    if(request.method==="GET"){
      if(query.has("cash"))return cashRates();
      if(query.has("media"))return await serveMedia(env,query.get("media"),{supplierId:s.id});
      if(query.get("tab")==="general")return json(await room(env,{...s,dashboard_access_token:params.token},"supplier",query.get("before")));
      return json(await dashboard(env,s,query));
    }
    if(request.method!=="POST")return json({}, {status:405});
    const p=await readPayload(request);
    if(p.action==="quoteOrder")return json(await quoteOrder(env,s,p,params.token));
    if(p.action==="read")await markRead(env,s.id,"","supplier",p.seen);
    else if(p.action==="message")await sendRoom(env,s,"supplier",p);
    else return json({}, {status:400});
    return json({ok:true});
  }catch(e){return json({error:e.status?e.message:"Service unavailable"},{status:e.status||500})}
}
