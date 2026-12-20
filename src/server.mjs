import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openDatabase, isoNow, transaction } from './database.mjs';
import { COOKIE, createId, hashPassword, checkPassword, normalizeEmail, validEmail, validPassword, currentUser, newSession, issueInvite, tokenHash, readToken, cookie, publicUser } from './auth.mjs';

const stages = ['discovery','design','development','review','launched'];
const leadStatuses = ['new','contacted','converted','closed'];
const staticFiles = {
  '/': ['index.html','text/html; charset=utf-8'],
  '/login': ['portal.html','text/html; charset=utf-8'],
  '/portal': ['portal.html','text/html; charset=utf-8'],
  '/activate': ['portal.html','text/html; charset=utf-8'],
  '/portal.css': ['portal.css','text/css; charset=utf-8'],
  '/portal.js': ['portal.js','text/javascript; charset=utf-8']
};
const base = new URL('../public/', import.meta.url);
const textField = (obj,key,max) => typeof obj[key]==='string' && obj[key].trim().length<=max ? obj[key].trim() : '';
class HttpError extends Error { constructor(status,message){super(message); this.status=status;} }
const requireField = (condition,message='Invalid input.') => { if(!condition) throw new HttpError(400,message); };
const noStore = { 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; connect-src 'self'" };
function send(res,status,value,headers={}) {
  res.writeHead(status,{...noStore,'Content-Type':'application/json; charset=utf-8',...headers});
  res.end(JSON.stringify(value));
}
async function body(req) {
  const contentType = String(req.headers['content-type']||'').split(';')[0];
  if (!['application/json','application/x-www-form-urlencoded'].includes(contentType)) throw new HttpError(415,'Unsupported format.');
  let chunks=[], bytes=0;
  for await (const chunk of req) {
    bytes+=chunk.length;
    if(bytes>16000) throw new HttpError(413,'Request too large.');
    chunks.push(chunk);
  }
  try {
    const raw=Buffer.concat(chunks).toString('utf8');
    const result=contentType==='application/json'?JSON.parse(raw):Object.fromEntries(new URLSearchParams(raw));
    if(!result || Array.isArray(result)||typeof result!=='object') throw Error();
    return result;
  } catch { throw new HttpError(400,'Invalid request body.'); }
}
function rateLimit(db,key,max,interval=600000) {
  const now=Date.now(), window=Math.floor(now/interval);
  const row=db.prepare('INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END, window=excluded.window RETURNING count').get(key,window);
  if(row.count>max) throw new HttpError(429,'Too many requests. Please try again later.');
}
const projectView=(db,p)=>({...p,updates:db.prepare('SELECT id,body,created_at FROM project_updates WHERE project_id=? ORDER BY created_at DESC').all(p.id)});
export function createApp({db=openDatabase(), origin=process.env.APP_ORIGIN||'http://localhost:3000', secure=process.env.NODE_ENV==='production'}={}) {
  const configuredOrigin = new URL(origin);
  if(configuredOrigin.origin!==origin || !['http:','https:'].includes(configuredOrigin.protocol)) throw Error('APP_ORIGIN must be an origin without a trailing slash.');
  if(secure&&configuredOrigin.protocol!=='https:') throw Error('Production requires HTTPS APP_ORIGIN.');
  const secureCookies = secure || configuredOrigin.protocol==='https:';
  // X-Forwarded-For is intentionally never trusted. Deployment on a reverse proxy
  // should add upstream rate limiting and set the app origin to its HTTPS URL.
  let lastCleanup=0, activeKdfs=0;
  const kdf=async fn=>{if(activeKdfs>=4)throw new HttpError(503,'Authentication is busy; try again shortly.'); activeKdfs++;try{return await fn()}finally{activeKdfs--}};
  return http.createServer(async (req,res)=>{
    try {
      const path=new URL(req.url,origin).pathname, method=req.method;
      const now=Date.now();
      if(now-lastCleanup>3600000){lastCleanup=now;db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now);db.prepare('DELETE FROM invites WHERE expires_at<=?').run(now);db.prepare('DELETE FROM limits WHERE window<?').run(Math.floor(now/600000)-144);}
      if(method==='GET' && staticFiles[path]){
        const [name,type]=staticFiles[path];const headers={...noStore,'Content-Type':type};
        if(path!=='/')headers['Content-Security-Policy']=noStore['Content-Security-Policy'].replace("'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'","'self'; style-src 'self'");
        res.writeHead(200,headers);res.end(readFileSync(new URL(name,base)));return;
      }
      if(!path.startsWith('/api/'))throw new HttpError(404,'Not found.');
      if(!['GET','POST','PATCH'].includes(method))throw new HttpError(405,'Method not allowed.');
      if(method!=='GET'&&req.headers.origin!==origin)throw new HttpError(403,'Invalid request origin.');
      const ip=req.socket.remoteAddress||'unknown';
      if(path==='/api/leads'&&method==='POST'){
        rateLimit(db,'lead:'+ip,12);
        const f=await body(req),name=textField(f,'name',100),email=normalizeEmail(f.email),company=textField(f,'company',140),brief=textField(f,'brief',1500);
        requireField(!f.nickname&&name&&validEmail(email)&&company&&brief,'Please complete the enquiry form.');
        const id=createId();
        db.prepare('INSERT INTO leads(id,created_at,name,email,company,brief) VALUES(?,?,?,?,?,?)').run(id,isoNow(),name,email,company,brief);
        return send(res,201,{id});
      }
      if(path==='/api/auth/login'&&method==='POST'){
        rateLimit(db,'login-ip:'+ip,30);
        const f=await body(req),email=normalizeEmail(f.email);
        requireField(validEmail(email)&&typeof f.password==='string'&&f.password.length<=128,'Invalid email or password.');
        rateLimit(db,'login-email:'+tokenHash(email),8);
        const user=db.prepare('SELECT * FROM users WHERE email=?').get(email);
        const ok=await kdf(()=>checkPassword(f.password,user?.password_hash));
        if(!ok)throw new HttpError(401,'Invalid email or password.');
        const old=readToken(req);
        if(old)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(old));
        const token=newSession(db,user.id);
        return send(res,200,{user:publicUser(user)},{'Set-Cookie':cookie(token,secureCookies)});
      }
      if(path==='/api/auth/activate'&&method==='POST'){
        rateLimit(db,'activate:'+ip,15);
        const f=await body(req);
        requireField(typeof f.token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(f.token)&&validPassword(f.password),'Use a valid invite and a password of 12–128 characters.');
        const digest=tokenHash(f.token);
        const invite=db.prepare('SELECT user_id FROM invites WHERE token_hash=? AND expires_at>?').get(digest,Date.now());
        if(!invite)throw new HttpError(400,'This invitation is invalid or expired.');
        const hash=await kdf(()=>hashPassword(f.password));
        const token=transaction(db,()=>{
          const consumed=db.prepare('DELETE FROM invites WHERE token_hash=? AND expires_at>?').run(digest,Date.now());
          if(!consumed.changes)throw new HttpError(400,'This invitation is invalid or expired.');
          const changed=db.prepare('UPDATE users SET password_hash=? WHERE id=? AND password_hash IS NULL AND role=\'client\'').run(hash,invite.user_id);
          if(!changed.changes)throw new HttpError(400,'This account is already active.');
          const old=readToken(req);
          if(old)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(old));
          return newSession(db,invite.user_id);
        });
        return send(res,200,{user:publicUser(db.prepare('SELECT id,email,name,role FROM users WHERE id=?').get(invite.user_id))},{'Set-Cookie':cookie(token,secureCookies)});
      }
      if(path==='/api/auth/logout'&&method==='POST'){
        const token=readToken(req); if(token)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(token));
        return send(res,200,{ok:true},{'Set-Cookie':cookie('',secureCookies,0)});
      }
      const user=currentUser(db,req);
      if(!user)throw new HttpError(401,'Please sign in.');
      if(path==='/api/auth/me'&&method==='GET')return send(res,200,{user});
      if(path==='/api/projects'&&method==='GET'){
        const rows=user.role==='admin'?
          db.prepare('SELECT p.*,u.name client_name,u.email client_email FROM projects p JOIN users u ON u.id=p.user_id ORDER BY p.updated_at DESC').all():
          db.prepare('SELECT id,title,brief,stage,created_at,updated_at FROM projects WHERE user_id=? ORDER BY updated_at DESC').all(user.id);
        return send(res,200,{projects:rows.map(p=>projectView(db,p))});
      }
      if(user.role!=='admin')throw new HttpError(403,'Administrator access required.');
      if(path==='/api/admin/leads'&&method==='GET')return send(res,200,{leads:db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all()});
      if(path==='/api/admin/clients'&&method==='GET')return send(res,200,{clients:db.prepare("SELECT id,name,email,created_at,password_hash IS NOT NULL active FROM users WHERE role='client' ORDER BY created_at DESC").all()});
      if(path==='/api/admin/clients'&&method==='POST'){
        const f=await body(req),email=normalizeEmail(f.email),name=textField(f,'name',100);
        requireField(name&&validEmail(email),'Enter a client name and valid email.');
        const result=transaction(db,()=>{
          let client=db.prepare('SELECT id,email,name,role,password_hash FROM users WHERE email=?').get(email);
          if(client && (client.role!=='client'||client.password_hash))throw new HttpError(409,'An active account already uses this email.');
          if(!client){client={id:createId(),email,name,role:'client'};db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(client.id,email,name,'client',null,isoNow());}
          return {client:publicUser(client),invite:origin+'/activate#'+issueInvite(db,client.id)};
        });
        return send(res,201,result);
      }
      if(path==='/api/admin/projects'&&method==='POST'){
        const f=await body(req),title=textField(f,'title',120),brief=textField(f,'brief',1500),clientId=textField(f,'clientId',80);
        requireField(title&&brief&&db.prepare("SELECT id FROM users WHERE id=? AND role='client'").get(clientId),'Select a client and enter the project details.');
        const id=createId(),date=isoNow();
        db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?)').run(id,clientId,title,brief,'discovery',date,date);
        return send(res,201,{id});
      }
      const leadMatch=path.match(/^\/api\/admin\/leads\/([a-z0-9-]+)$/i);
      if(leadMatch&&method==='PATCH'){
        const f=await body(req);
        requireField(leadStatuses.includes(f.status),'Invalid enquiry status.');
        if(!db.prepare('UPDATE leads SET status=? WHERE id=?').run(f.status,leadMatch[1]).changes)throw new HttpError(404,'Enquiry not found.');
        return send(res,200,{ok:true});
      }
      const projectMatch=path.match(/^\/api\/admin\/projects\/([a-z0-9-]+)$/i);
      if(projectMatch&&method==='PATCH'){
        const f=await body(req),stage=f.stage,update=textField(f,'update',2000);
        requireField(stages.includes(stage),'Invalid project stage.');
        if(f.update&&!update)throw new HttpError(400,'Update is too long.');
        transaction(db,()=>{
          const changed=db.prepare('UPDATE projects SET stage=?,updated_at=? WHERE id=?').run(stage,isoNow(),projectMatch[1]);
          if(!changed.changes)throw new HttpError(404,'Project not found.');
          if(update)db.prepare('INSERT INTO project_updates VALUES(?,?,?,?)').run(createId(),projectMatch[1],update,isoNow());
        });
        return send(res,200,{ok:true});
      }
      throw new HttpError(404,'Not found.');
    } catch(error) {
      if(res.headersSent){res.end();return;}
      if(!(error instanceof HttpError)) console.error('Request processing failed:',error.code||error.name);
      send(res,error.status||500,{error:error.status?error.message:'Something went wrong. Please try again.'});
    }
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||3000);createApp().listen(port,'0.0.0.0',()=>console.log('Arvista Web listening on port '+port));
}
