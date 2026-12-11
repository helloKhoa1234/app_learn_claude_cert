const cache=new Map<string,{text:string;at:number}>();
const bytes=(text:string)=>new TextEncoder().encode(text).length;
export function splitText(text:string,max=450){const chunks:string[]=[];let chunk='';for(const word of text.split(/(\s+)/)){if(bytes(chunk+word)<=max){chunk+=word;continue;}if(chunk.trim())chunks.push(chunk.trim());chunk='';for(const char of word){if(bytes(chunk+char)>max){chunks.push(chunk);chunk='';}chunk+=char;}}if(chunk.trim())chunks.push(chunk.trim());return chunks;}
export async function translateRequest(request:Request){
  const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Yêu cầu không hợp lệ.'},{status:403});
  try{
    const raw=await request.text();if(raw.length>12000)return Response.json({error:'Vui lòng chọn đoạn ngắn hơn.'},{status:413});
    const {text}=JSON.parse(raw);if(typeof text!=='string'||!text.trim()||text.length>2000)return Response.json({error:'Chọn từ hoặc đoạn tối đa 2.000 ký tự để dịch.'},{status:400});
    const input=text.trim(),hit=cache.get(input);if(hit&&Date.now()-hit.at<86400000)return Response.json({translation:hit.text,provider:'MyMemory',cached:true});
    const chunks=splitText(input);if(chunks.length>8)return Response.json({error:'Hãy chọn một đoạn ngắn hơn để dịch.'},{status:400});
    const translated:string[]=[];
    for(const chunk of chunks){const url=new URL('https://api.mymemory.translated.net/get');url.searchParams.set('q',chunk);url.searchParams.set('langpair','en|vi');
      const response=await fetch(url,{signal:AbortSignal.timeout(9000),headers:{Accept:'application/json'}});if(!response.ok)throw new Error('upstream');
      const data=await response.json() as {responseStatus:number|string;quotaFinished?:boolean;responseData?:{translatedText?:string}};
      if(data.quotaFinished||[429,403].includes(Number(data.responseStatus)))return Response.json({error:'Dịch vụ dịch đã hết hạn mức tạm thời. Từ vựng có sẵn và bản dịch đã lưu vẫn dùng được.'},{status:429});
      if(Number(data.responseStatus)!==200||!data.responseData?.translatedText)throw new Error('invalid translation');translated.push(data.responseData.translatedText);
    }
    const translation=translated.join(' ');if(cache.size>=500)cache.delete(cache.keys().next().value!);cache.set(input,{text:translation,at:Date.now()});
    return Response.json({translation,provider:'MyMemory',cached:false},{headers:{'Cache-Control':'no-store'}});
  }catch{return Response.json({error:'Chưa kết nối được dịch vụ dịch. Hãy thử lại hoặc tra thuật ngữ có sẵn.'},{status:502});}
}
