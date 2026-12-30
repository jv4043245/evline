import {replaceLookup} from '../../_lib/photo-lookup.js';
import {json} from '../../_lib/http.js';
export async function onRequestPost({env,request}){
 try{
  const s=await request.text();
  if(s.length>14000000)throw Error('size');
  const {rows,date}=JSON.parse(s);
  return json({count:await replaceLookup(env.DB,rows,date)});
 }catch(e){
  return json({error:String(e.message).startsWith('D1')?'Помилка бази даних. Перевірте імпорт.':'Перевірте файл довідника'},{status:422});
 }
}
