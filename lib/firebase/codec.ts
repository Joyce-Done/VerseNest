// Keep each Firestore chunk below its document/field limits. Preserve large family backups.
export const FAMILY_MAX_BYTES=4_000_000;
export function encodeFamily(data:unknown){
 const bytes=Buffer.from(JSON.stringify(data),'utf8');
 if(bytes.length>FAMILY_MAX_BYTES)throw Error('Family backup is too large.');
 const chunks:string[]=[];for(let i=0;i<bytes.length;i+=180_000)chunks.push(bytes.subarray(i,i+180_000).toString('base64'));
 return chunks;
}
export function decodeFamily(chunks:string[]){return JSON.parse(Buffer.concat(chunks.map(c=>Buffer.from(c,'base64'))).toString('utf8'));}
