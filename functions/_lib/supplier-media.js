// Access is always checked against the parent record before reading any bytes.
export async function prepareMedia(env, url) {
  if (!url || url.length <= 1500000) return {url, writes: []};
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS supplier_media_parts(
    file_id TEXT, seq INTEGER, data TEXT NOT NULL, PRIMARY KEY(file_id,seq))`).run();
  await env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS supplier_media_cleanup AFTER DELETE ON supplier_request_images
    WHEN OLD.image_url LIKE 'parts:%' BEGIN
      DELETE FROM supplier_media_parts WHERE file_id=substr(OLD.image_url,7);
    END`).run();
  const id = crypto.randomUUID();
  const writes = [];
  for (let i=0;i<url.length;i+=1000000) {
    writes.push(env.DB.prepare("INSERT INTO supplier_media_parts VALUES (?,?,?)")
      .bind(id,writes.length,url.slice(i,i+1000000)));
  }
  return {url:"parts:"+id, writes};
}

export const imageQuery = `SELECT id,supplier_request_id,quote_id,image_type,created_at,
  CASE WHEN image_url LIKE 'data:%' OR image_url LIKE 'parts:%' THEN NULL ELSE image_url END AS image_url
  FROM supplier_request_images`;

export function linkImages(images,token) {
  for(const image of images) {
    if(image.image_url===null)image.image_url="/api/supplier/request/"+encodeURIComponent(token)+"?media="+encodeURIComponent(image.id);
  }
}

export async function serveMedia(env,id,{supplierId,token}) {
  const row = supplierId
    ? await env.DB.prepare("SELECT json_extract(attachment,'$.url') AS url FROM supplier_room WHERE id=? AND supplier_id=?").bind(id,supplierId).first()
    : await env.DB.prepare(`SELECT i.image_url AS url FROM supplier_request_images i
        JOIN supplier_requests r ON r.id=i.supplier_request_id WHERE i.id=? AND r.access_token=?`).bind(id,token).first();
  let url=row?.url;
  if(url?.startsWith("parts:")){
    const parts=await env.DB.prepare("SELECT data FROM supplier_media_parts WHERE file_id=? ORDER BY seq").bind(url.slice(6)).all();
    url=parts.results.map(p=>p.data).join("");
  }
  const match=url?.match(/^data:(image\/(?:png|jpe?g|webp)|application\/pdf);base64,/i);
  if(!match)return new Response(null,{status:404});
  const mime=match[1].toLowerCase().replace("image/jpg","image/jpeg");
  const headers={"Content-Type":mime,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer",
    "X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin",
    "Content-Disposition":mime==="application/pdf"?'attachment; filename="EVLine.pdf"':"inline"};
  try{return new Response(Uint8Array.fromBase64 ? Uint8Array.fromBase64(url.slice(match[0].length)) :
    decodeBytes(url.slice(match[0].length)),{headers});}
  catch{return new Response(null,{status:422});}
}

function decodeBytes(data){
  const binary=atob(data);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
  return bytes;
}
