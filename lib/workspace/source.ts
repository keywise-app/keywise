// One private, bounded document-reading path for leases and receipts.
export async function readPrivateSource(db:any,actor:string,body:any) {
  const {storage_path,fileType}=body;
  if (typeof storage_path!=='string' || !storage_path.startsWith(`${actor}/`) || storage_path.includes('..') || storage_path.length>300) throw new Response('Select a document owned by your account.',{status:400});
  if (!['application/pdf','image/jpeg','image/png','image/webp'].includes(fileType)) throw new Response('Use a PDF, JPEG, PNG or WebP file.',{status:400});
  const {data:file,error}=await db.storage.from('workspace-sources').download(storage_path);
  if (error || !file) throw new Response('Source document not found.',{status:404});
  if (file.size>10*1024*1024) throw new Response('Use a file under 10 MB or enter the lease manually.',{status:413});
  const buffer=Buffer.from(await file.arrayBuffer());
  let pageCount:number|undefined;
  if (fileType==='application/pdf') {
   if (buffer.subarray(0,5).toString()!=='%PDF-') throw new Response('This file is not a PDF.',{status:400});
   const {PDFParse}=await import('pdf-parse');
   const parser=new PDFParse({data:buffer});
   try {const info=await parser.getInfo();pageCount=info.total;} catch {throw new Response('Could not read this PDF. Enter the lease manually.',{status:422});} finally {await parser.destroy();}
   if (!pageCount || pageCount>40) throw new Response('Use a PDF of up to 40 pages or enter the lease manually.',{status:413});
  } else {
   const valid=fileType==='image/png' ? buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : fileType==='image/jpeg' ? buffer[0]===255&&buffer[1]===216 : buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP';
   if (!valid) throw new Response('The file does not match its selected format.',{status:400});
  }
  const {error:limitError}=await db.rpc('workspace_extraction_limit',{p_actor:actor});
  if(limitError)throw new Response(/limit reached/i.test(limitError.message || '')?'Document reading limit reached. Enter details manually or try again later.':'Document reading is temporarily unavailable. Enter details manually or retry.',{status:/limit reached/i.test(limitError.message || '')?429:503});

 return {storage_path,fileType,buffer,pageCount};
}
