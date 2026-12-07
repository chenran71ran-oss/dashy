// Kenneth portal · original Dashy frontend + Cloudflare Assets + KV.
// Runtime ADMIN_TOKEN only; never put the password in frontend build variables.
import { parse as parseYaml } from 'yaml';
import configSchema from '../src/utils/config/ConfigSchema.json' with { type: 'json' };
import { themeLabels } from '../src/utils/ThemeCatalog.js';
import validSchema from './config-validator.cjs';
import { readWeather } from './weather.mjs';
import { discoverDescription, discoverIcon, fetchPublicIcon, publicIconUrl } from './icon-discovery.mjs';
import { iconCacheKey, cacheIconAsset, ICON_CACHE_SECONDS, ICON_BROWSER_SECONDS } from './icon-cache.mjs';
import { publicLoginAppearance } from './login-appearance.mjs';
import { CONFIG_KEY, configPath, configKey, saveConfig, listHistory, readHistory } from './config-storage.mjs';
import { statusCheck, pingCheck, corsProxy, backendService } from './services.mjs';

const OLD_CONFIG_KEY = 'kenneth-home:config:v1';
const FAVORITES_KEY = 'kenneth-home:theme-favorites:v1';
export const DEFAULT_CONFIG = {
  pageInfo: { title: 'Home Lab', description: '', logo: '/mech/blue.png' },
  appConfig: { theme: 'nord-frost', language: 'zh-CN', layout: 'auto', iconSize: 'medium',
    defaultOpeningMethod: 'newtab', enableServiceWorker: false, enableErrorReporting: false,
    statusCheck: false, disableUpdateChecks: true, faviconApi: 'local',
    enableFontAwesome: false, enableMaterialDesignIcons: false, webSearch: { disableWebSearch: true } },
  sections: [],
};
const BASE_HEADERS = {'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};

function json(data, status=200, extraHeaders={}) {
  return new Response(JSON.stringify(data), {status,headers:{...BASE_HEADERS,'content-type':'application/json; charset=utf-8',...extraHeaders}});
}
function fail(message,status=400) { const e=new Error(message);e.status=status;throw e; }
// Sessions last 30 days and slide: an authenticated page load or config poll
// reissues the cookie once it is a day old, so a browser in regular use stays signed in.
const SESSION_SECONDS=30*24*60*60;
const SESSION_RENEW_SECONDS=24*60*60;
// One isolate serves many concurrent requests. Share an in-flight icon fetch
// between them; entries are removed when settled, so the map cannot grow.
const iconFetches=new Map();
function sharedIconFetch(href) {
  let task=iconFetches.get(href);
  if(!task){task=fetchPublicIcon(href).finally(()=>iconFetches.delete(href));iconFetches.set(href,task);}
  return task;
}
const toBase64=bytes=>{let binary='';for(let at=0;at<bytes.length;at+=8192)binary+=String.fromCharCode(...bytes.slice(at,at+8192));return btoa(binary);};
const encoder=new TextEncoder();
function requirePassword(env){
  if(typeof env.ADMIN_TOKEN!=='string'||!env.ADMIN_TOKEN) fail('请检查 ADMIN_TOKEN，当前未读取到管理员密码',503);
  return env.ADMIN_TOKEN;
}
async function checkPassword(value,env){
  const expected=requirePassword(env);
  if(typeof value!=='string'||value.length>1024) fail('管理员密码不正确',401);
  const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',encoder.encode(value)),crypto.subtle.digest('SHA-256',encoder.encode(expected))]);
  const aa=new Uint8Array(a),bb=new Uint8Array(b);let mismatch=0;
  for(let i=0;i<aa.length;i++) mismatch|=aa[i]^bb[i];
  if(mismatch) fail('管理员密码不正确',401);
}
function sessionName(req){return new URL(req.url).protocol==='https:'?'__Host-kh_session':'kh_session';}
function cookie(req,value,seconds){return sessionName(req)+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds+(new URL(req.url).protocol==='https:'?'; Secure':'');}
function base64url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
function unbase64url(s){return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));}
async function sessionKey(env){return crypto.subtle.importKey('raw',encoder.encode(requirePassword(env)),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
function signatureInput(req,payload){return encoder.encode('kenneth-home:v02:'+new URL(req.url).host+':'+payload);}
async function newSession(req,env){
  const payload=String(Math.floor(Date.now()/1000)+SESSION_SECONDS)+'.'+crypto.randomUUID();
  const sig=await crypto.subtle.sign('HMAC',await sessionKey(env),signatureInput(req,payload));
  return payload+'.'+base64url(sig);
}
async function authorize(req,env){
  requirePassword(env);
  const value=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(sessionName(req)+'='))?.slice(sessionName(req).length+1)||'';
  const match=/^(\d{10})\.([a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if(!match) fail('请先登录总站',401);
  const expires=Number(match[1]),now=Math.floor(Date.now()/1000);
  if(expires<=now||expires>now+SESSION_SECONDS+60) fail('登录已过期，请重新输入管理员密码',401);
  let valid=false;
  try{valid=await crypto.subtle.verify('HMAC',await sessionKey(env),unbase64url(match[3]),signatureInput(req,match[1]+'.'+match[2]));}catch{}
  if(!valid) fail('登录已过期，请重新输入管理员密码',401);
  return expires;
}
async function renewedSession(req,env,expires){
  if(expires-Math.floor(Date.now()/1000)>SESSION_SECONDS-SESSION_RENEW_SECONDS) return {};
  return {'set-cookie':cookie(req,await newSession(req,env),SESSION_SECONDS)};
}
function sameOrigin(req,u){
  const origin=req.headers.get('origin');
  if(origin&&origin!==u.origin) fail('请从总站页面操作',403);
  if(req.headers.get('sec-fetch-site')==='cross-site') fail('跨站请求已拒绝',403);
}
async function limitedBody(req,maxBytes=3000000) {
  if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) fail('请使用 JSON 格式',415);
  if(Number(req.headers.get('content-length')||0)>maxBytes) fail('配置文件过大',413);
  const reader=req.body?.getReader();if(!reader) fail('配置不能为空');
  const chunks=[];let size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes){await reader.cancel();fail('配置文件过大',413);}chunks.push(value);}
  const body=new Uint8Array(size);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.length;}
  try{return JSON.parse(new TextDecoder().decode(body));}catch{fail('JSON 格式不正确');}
}

function validateUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) fail('网址格式不正确');
  let parsed;
  try { parsed = new URL(value); } catch { fail('请填写完整的 HTTP/HTTPS 网址'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) fail('网站仅支持不含账号密码的 HTTP/HTTPS 地址');
}
export function validateConfig(raw, isRoot = true) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('配置格式不正确');
  // Keep the explicitly requested single CF password; other Dashy options are not rewritten.
  if (raw.appConfig?.auth?.users?.length || raw.appConfig?.auth?.enableKeycloak || raw.appConfig?.auth?.enableOidc) fail('登录统一使用 Cloudflare 的 ADMIN_TOKEN，无需设置第二套账户');
  if (!validSchema(raw)) fail('配置校验失败：' + (validSchema.errors?.[0]?.instancePath || '/') + ' ' + (validSchema.errors?.[0]?.message || '格式不正确'));
  const config = structuredClone(raw);
  config.pageInfo ||= {};
  if (isRoot && (!config.pageInfo.title || /^Kenneth\s*的/.test(config.pageInfo.title))) config.pageInfo.title = 'Home Lab';
  if (isRoot) config.pageInfo.logo ||= '/kenneth-mech.svg';
  config.appConfig ||= {};
  delete config.appConfig.auth;
  for (const page of config.pages || []) {
    if (/^https?:\/\//i.test(page.path)) validateUrl(page.path);
    else configPath(page.path);
  }
  function items(list, depth = 0) {
    for (const item of list || []) {
      if (item.url) validateUrl(item.url);
      if (item.statusCheckUrl) validateUrl(item.statusCheckUrl);
      if (item.localUrl) validateUrl(item.localUrl);
      if (item.icon && /^(javascript|vbscript):/i.test(item.icon)) fail('图标地址无效');
      if (item.subItems) items(item.subItems, depth + 1);
    }
  }
  for (const section of config.sections || []) {
    for (const widget of section.widgets || []) {
      const type = widget.type?.toLowerCase();
      const options = widget.options || {};
      if (type === 'clock') {
        try { new Intl.DateTimeFormat(options.format || 'zh-CN', { timeZone: options.timeZone || 'UTC' }).format(); }
        catch { fail('时钟的时区或语言格式无效'); }
      }
      if (type === 'image') {
        if (typeof options.imagePath !== 'string' || !options.imagePath.trim()) fail('图片小组件需要图片地址');
        if (!/^\/(?!\/)/.test(options.imagePath)) validateUrl(options.imagePath);
      }
      if (type === 'iframe') {
        validateUrl(options.url);
        if (options.frameHeight !== undefined && (!Number.isFinite(options.frameHeight) || options.frameHeight < 80 || options.frameHeight > 1200)) fail('嵌入网页高度应为80至1200像素');
      }
    }
    items(section.items);
  }
  return config;
}
function migrate(old) {
  const config = structuredClone(DEFAULT_CONFIG);
  config.pageInfo.title = old.title || config.pageInfo.title;
  config.pageInfo.description = old.subtitle || config.pageInfo.description;
  const icons = { play: '🎬', activity: '📊', globe: '🌐', book: '📚', tool: '🛠️', cloud: '☁️', server: '🖥️', shield: '🛡️', code: '💻', music: '🎵' };
  const sections = new Map();
  for (const link of old.links || []) {
    // Only skip the two historically auto-generated defaults; preserve user entries.
    if ((link.id === 'monitor' && link.name === '订阅监控' && link.url === 'https://sub-monitor.chenran71ran.cc/') ||
      (link.id === 'emby' && link.name === 'Emby' && link.url === 'https://emby.chenran71ran.cc/')) continue;
    const name = link.category || '未分类';
    if (!sections.has(name)) sections.set(name, { name, items: [] });
    const section = sections.get(name);
    const item = { title: link.name, url: link.url, description: link.description || '', icon: link.iconData || icons[link.icon] || '🔗', target: 'newtab' };
    if (link.hidden) item.displayData = { hideFromHomepage: true };
    if (link.subcategory) {
      let group = section.items.find((g) => g.title === link.subcategory && g.subItems);
      if (!group) { group = { title: link.subcategory, subItems: [] }; section.items.push(group); }
      group.subItems.push(item);
    } else if (link.pinned) section.items.unshift(item);
    else section.items.push(item);
  }
  config.sections = [...sections.values()];
  return validateConfig(config);
}
async function readConfig(env) {
  if (!env.HOME_KV) fail('请检查现有 HOME_KV 绑定', 503);
  const stored = await env.HOME_KV.get(CONFIG_KEY);
  if (stored !== null) {
    try { return validateConfig(JSON.parse(stored)); }
    catch (e) { fail('云端配置无法读取：' + e.message, 503); }
  }
  const legacy = await env.HOME_KV.get(OLD_CONFIG_KEY);
  if (legacy !== null) {
    try { return migrate(JSON.parse(legacy)); }
    catch (e) { fail('旧配置转换失败：' + e.message + '。旧配置仍保留在原 KV 键中。', 503); }
  }
  return structuredClone(DEFAULT_CONFIG);
}
export default {
  async fetch(req, env, ctx) {
    try {
      const u = new URL(req.url), method = req.method;
      if (u.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) {
        u.protocol = 'https:'; return Response.redirect(u.href, 308);
      }
      if (u.pathname === '/api/login-appearance' && method === 'GET') {
        // Public presentation only; the complete configuration stays authenticated.
        let config=DEFAULT_CONFIG;
        try {config=await readConfig(env);}catch{}
        return json(publicLoginAppearance(config.appConfig));
      }
      if (u.pathname === '/api/login' && method === 'POST') {
        sameOrigin(req, u);
        const body = await limitedBody(req, 6000);
        await checkPassword(body?.password, env);
        await readConfig(env);
        return json({ ok: true }, 200, { 'set-cookie': cookie(req, await newSession(req, env), SESSION_SECONDS) });
      }
      if (u.pathname === '/api/logout' && method === 'POST') {
        sameOrigin(req, u);
        return json({ ok: true }, 200, { 'set-cookie': cookie(req, '', 0) });
      }
      if (u.pathname === '/api/session' && method === 'GET') {
        const expires = await authorize(req, env);
        return json({ authenticated: true }, 200, await renewedSession(req, env, expires));
      }
      if (u.pathname === '/api/theme' && method === 'PATCH') {
        sameOrigin(req,u);await authorize(req,env);
        if(!env.HOME_KV)fail('HOME_KV 未绑定，主题尚未保存',503);
        const body=await limitedBody(req,60000);
        if(typeof body.theme!=='string'||!Object.hasOwn(themeLabels,body.theme))fail('请选择内置主题');
        const config=await readConfig(env);
        const app={...config.appConfig,theme:body.theme};
        // Explicit shared selection takes precedence over device day/night settings.
        delete app.dayTheme;delete app.nightTheme;
        if(Object.hasOwn(body,'colors')) {
          const colors=body.colors;
          if(colors!==null && (typeof colors!=='object'||Array.isArray(colors)||Object.keys(colors).length>200||Object.entries(colors).some(([k,v])=>!/^[-a-z][a-z0-9-]{0,79}$/i.test(k)||typeof v!=='string'||v.length>500)))fail('主题颜色格式不正确');
          app.customColors={...app.customColors};
          if(colors===null)delete app.customColors[body.theme];
          else app.customColors[body.theme]=colors;
        }
        await saveConfig(env,'/conf.yml',{...config,appConfig:app});
        return json({theme:body.theme,...(Object.hasOwn(body,'colors')?{colors:body.colors}:{})});
      }
      const servicePath = u.pathname.replace(/\/$/, '');
      if (['/status-check', '/ping-check', '/system-info', '/cors-proxy', '/get-user'].includes(servicePath)) {
        sameOrigin(req, u); await authorize(req, env);
        if (servicePath === '/cors-proxy') return await corsProxy(req, env);
        if (method !== 'GET') return json({ error: '请求方法不支持' }, 405);
        if (servicePath === '/status-check') return json(await statusCheck(u.searchParams, env));
        if (servicePath === '/ping-check') return json(await pingCheck(u.searchParams, env));
        if (servicePath === '/get-user') return json({ user: 'admin', username: 'admin', isLoggedIn: true, isAdmin: true });
        const data = await backendService('/system-info', u.searchParams, env);
        if (!data) return json({ success: false, message: '主机系统信息需要在 CF 设置 DASHY_BACKEND_URL，Worker 不提供主机 CPU/内存数据。' }, 503);
        return json(data);
      }
      if (u.pathname === '/api/config-backups' && method === 'GET') {
        sameOrigin(req, u); await authorize(req, env);
        const path = configPath(u.searchParams.get('filename') || '/conf.yml');
        const id = u.searchParams.get('id');
        if (!id) return json({ backups: await listHistory(env, path) });
        const raw = await readHistory(env, path, id);
        if (raw === null) return json({ error: '备份已过期或不存在' }, 404);
        return json({ config: JSON.parse(raw), filename: path });
      }
      if (u.pathname === '/api/theme-favorites' && ['GET','POST','PATCH'].includes(method)) {
        sameOrigin(req,u);await authorize(req,env);
        if(!env.HOME_KV)fail('HOME_KV 未绑定',503);
        const saved=await env.HOME_KV.get(FAVORITES_KEY);
        let favorites=saved===null?[]:JSON.parse(saved);
        if(method!=='GET') {
          const body=await limitedBody(req,20000);
          if(method==='POST') {
            if(!Array.isArray(body.favorites)||body.favorites.length>200||body.favorites.some(x=>typeof x!=='string'||!x||x.length>100))fail('收藏主题格式不正确');
            if(saved===null)favorites=[...new Set(body.favorites)];
          } else {
            if(typeof body.theme!=='string'||!body.theme||body.theme.length>100||typeof body.favorite!=='boolean')fail('收藏主题格式不正确');
            favorites=favorites.filter(x=>x!==body.theme);
            if(body.favorite)favorites.push(body.theme);
            if(favorites.length>200)fail('收藏主题数量过多');
          }
          if(method==='PATCH'||saved===null)await env.HOME_KV.put(FAVORITES_KEY,JSON.stringify(favorites));
        }
        return json({favorites,exists:saved!==null||method!=='GET'});
      }
      if(u.pathname==='/api/icon-image' && method==='GET') {
        sameOrigin(req,u);await authorize(req,env);
        const value=u.searchParams.get('url');
        if(!value||value.length>4096)fail('图标地址无效');
        const target=publicIconUrl(value);
        const key=await iconCacheKey(target.href);
        const cached=await env.HOME_KV?.get(key);let body,mime;
        if(cached){const data=JSON.parse(cached);mime=data.mime;body=Uint8Array.from(atob(data.body),c=>c.charCodeAt(0));}
        else {
          // Structured logs (Workers Logs) show which websites fail or slow down a cold start.
          const started=Date.now();
          try { ({bytes:body,mime}=await sharedIconFetch(target.href)); }
          catch(error) { console.warn({event:'icon-fetch-failed',host:target.hostname,path:target.pathname,reason:error.message}); throw error; }
          const ms=Date.now()-started;
          if(ms>1000)console.log({event:'icon-fetch-slow',host:target.hostname,path:target.pathname,ms});
          // Cache contention must never turn a successfully fetched image into an error,
          // and the response does not wait for the KV write.
          if(env.HOME_KV) {
            const write=Promise.resolve().then(()=>env.HOME_KV.put(key,JSON.stringify({mime,body:toBase64(body)}),{expirationTtl:ICON_CACHE_SECONDS})).catch(()=>{});
            if(ctx?.waitUntil)ctx.waitUntil(write);else await write;
          }
        }
        // Only validated public image bytes may be reused by this browser.
        // Authentication errors, configuration and discovery responses remain no-store.
        return new Response(body,{headers:{...BASE_HEADERS,'cache-control':`private, max-age=${ICON_BROWSER_SECONDS}`,'vary':'Cookie','content-type':mime,'content-security-policy':"default-src 'none'; sandbox",'x-frame-options':'DENY'}});
      }
      if (['/conf.yml', '/api/config'].includes(u.pathname) && method === 'GET') {
        const expires = await authorize(req, env);
        const config = await readConfig(env);
        return json(u.pathname === '/conf.yml' ? config : { config }, 200, await renewedSession(req, env, expires));
      }
      if (u.pathname === '/api/icon-discovery' && method === 'POST') {
        sameOrigin(req, u); await authorize(req, env);
        const body = await limitedBody(req, 4096);
        try {
          const page=body.page && publicIconUrl(body.page);
          if(page && page.origin!==publicIconUrl(body.origin).origin)throw new Error('Public HTTPS site required');
          return json(await discoverIcon(page?.href||body.origin,fetch,{page:!!page,onImage:(url,asset)=>cacheIconAsset(env.HOME_KV,url,asset)}));
        }
        catch (error) { return json({ icon: '', source: 'unavailable', reason: ['dns','request','html','timeout'].includes(error.iconReason)?error.iconReason:'public-site-required' }); }
      }
      if (u.pathname === '/api/site-description' && method === 'POST') {
        sameOrigin(req, u); await authorize(req, env);
        const body = await limitedBody(req, 4096);
        try { return json(await discoverDescription(body.page)); }
        catch (error) { return json({ description: '', reason: ['dns','request','html','timeout'].includes(error.iconReason)?error.iconReason:'public-site-required' }); }
      }
      if (['/api/config', '/config-manager/save'].includes(u.pathname) && ['POST', 'PUT'].includes(method)) {
        sameOrigin(req, u); await authorize(req, env);
        if (!env.HOME_KV) fail('HOME_KV 未绑定，修改尚未保存', 503);
        const body = await limitedBody(req);
        const path = configPath(body.filename || '/conf.yml');
        let raw = body.config || body;
        if (typeof raw === 'string') { try { raw = parseYaml(raw, { maxAliasCount: 100 }); } catch { fail('YAML 配置格式不正确'); } }
        const config = validateConfig(raw, path === '/conf.yml');
        await saveConfig(env, path, config);
        for (const page of config.pages || []) {
          if (/^https?:\/\//i.test(page.path)) continue;
          const key = configKey(page.path);
          if (await env.HOME_KV.get(key) === null) await env.HOME_KV.put(key, JSON.stringify({ pageInfo: { title: page.name }, sections: [] }));
        }
        return json({ success: true, message: '配置已保存到云端，上一版本已自动备份', config, filename: path });
      }
      if (u.pathname === '/api/weather' && method === 'GET') {
        sameOrigin(req, u); await authorize(req, env);
        return json(await readWeather(u.searchParams, env));
      }
      if (u.pathname.startsWith('/api/')) return json({ error: '接口或方法不存在' }, 404);
      if (/\.ya?ml$/i.test(u.pathname)) {
        await authorize(req, env);
        const path = configPath(decodeURIComponent(u.pathname));
        const raw = await env.HOME_KV.get(configKey(path));
        if (raw !== null) return json(validateConfig(JSON.parse(raw), path === '/conf.yml'));
        return json({ error: '配置文件不存在，请先保存页面列表或导入子页面配置' }, 404);
      }
      if (u.pathname === '/schema.json' && method === 'GET') { await authorize(req, env); return json(configSchema); }
      if (/^\/(?:config-manager|schema)(?:\/|$)/.test(u.pathname)) {
        await authorize(req, env); return json({ error: 'CF 配置通过 /api/config 保存，配置历史通过 /api/config-backups 读取' }, 404);
      }
      if (!['GET', 'HEAD'].includes(method)) return json({ error: '请求方法不支持' }, 405);
      const response = await env.ASSETS.fetch(req);
      // A build file that no longer exists (an older tab after a deployment) must fail as a 404,
      // not as the app's HTML page, so the browser reports it and the page can recover.
      if (u.pathname.startsWith('/assets/') && (response.headers.get('content-type') || '').includes('text/html')) {
        await response.body?.cancel();
        return new Response('Not found', { status: 404, headers: { ...BASE_HEADERS, 'content-type': 'text/plain; charset=utf-8' } });
      }
      const headers = new Headers(response.headers);
      headers.set('x-content-type-options', 'nosniff');
      headers.set('referrer-policy', 'no-referrer');
      headers.set('x-frame-options', 'DENY');
      if (response.status===200 && /^\/portal-icons\/.+\.(?:svg|png|jpg|webp)$/.test(u.pathname)) headers.set('cache-control','public, max-age=3600');
      // Vite output under /assets/ carries a content hash, so a changed file always has a new name.
      if (response.status===200 && /^\/assets\/[^/]+-[\w-]{8}\.(?:js|css|woff2?|ttf|png|svg|jpg|webp)$/.test(u.pathname)) headers.set('cache-control','public, max-age=31536000, immutable');
      if (headers.get('content-type')?.includes('text/html')) headers.set('cache-control', 'no-store');
      return new Response(response.body, { status: response.status, headers });
    } catch (e) {
      return json({ success: false, error: e.status ? e.message : '服务暂时不可用，请重试', message: e.status ? e.message : '服务暂时不可用，请重试' }, e.status || 503);
    }
  },
};
