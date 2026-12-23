import {translateSupplierText,supplierTranslationLooksMissing} from "../../_lib/supplier-translation.js";
import { json } from "../../_lib/http.js";
import { supplierTelegramSettingsStatus } from "../../_lib/supplier-portal.js";

export async function onRequestGet({ env }) {
  const settings = await supplierTelegramSettingsStatus(env);
  const pairs=[
    ["Нужны 2 штуки. Пришлите фото маркировки и уточните срок доставки.","ru","zh-CN"],
    ["有现货，明天可以发货。请确认需要左侧还是右侧。","zh-CN","ru"]
  ];
  settings.translation.probes=await Promise.all(pairs.map(async ([source,from,to])=>{
    const translated=await translateSupplierText(env,source,{from,to});
    return {from,to,result:supplierTranslationLooksMissing(source,translated,{to})?"Перевод недоступен":translated};
  }));
  return json({ ok: true, settings });
}
