import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Identity } from '../../../packages/contracts/src/models.ts';
import { fail, text } from './domain.ts';
import type { Env } from './env.ts';
import { digest } from './repository.ts';
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 5000, cooldownDuration: 30000 });
export async function identity(request: Request, env: Env): Promise<Identity> {
  const token=request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(!token || !env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_ID.startsWith('CONFIGURE')) fail('UNAUTHENTICATED',401);
  try {
    const {payload}=await jwtVerify(token!,googleKeys,{algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],audience:env.GOOGLE_CLIENT_ID});
    if(!payload.sub || !payload.email || payload.email_verified!==true) fail('UNAUTHENTICATED',401);
    let picture:string|undefined;
    if(typeof payload.picture==='string'){try{const u=new URL(payload.picture);if(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&(u.hostname==='googleusercontent.com'||u.hostname.endsWith('.googleusercontent.com')))picture=u.href;}catch{/* A missing Google image uses the default avatar. */}}
    return {sub:payload.sub,email:String(payload.email).toLowerCase(),name:String(payload.name??payload.email).slice(0,120),emailVerified:true,authoritativeEmail:String(payload.email).endsWith('@gmail.com')||typeof payload.hd==='string',hd:typeof payload.hd==='string'?payload.hd:undefined,picture};
  } catch {return fail('UNAUTHENTICATED',401);}
}
export async function verifyLoginNonce(request:Request,env:Env,nonce:unknown) {
  const token=request.headers.get('Authorization')?.slice(7)??'';
  const payload=await jwtVerify(token,googleKeys,{algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],audience:env.GOOGLE_CLIENT_ID});
  if(payload.payload.nonce!==nonce) fail('UNAUTHENTICATED',401);
  const hash=await digest(text(nonce,128));
  const r=await env.DB.prepare('DELETE FROM auth_challenges WHERE hash=? AND expires_at>? RETURNING hash').bind(hash,Date.now()).first();
  if(!r) fail('UNAUTHENTICATED',401);
}
export async function limited(env:Env,key:string,max:number,period=60000) {
  const window=Math.floor(Date.now()/period);
  const r=await env.DB.prepare('INSERT INTO rate_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count').bind(key,window).first<{count:number}>();
  if(r && r.count>max) fail('RATE_LIMITED',429);
}
