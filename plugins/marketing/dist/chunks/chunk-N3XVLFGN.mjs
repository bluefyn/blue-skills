import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);
import{b as f,d as h}from"./chunk-SAUCS7O5.mjs";import{spawn as k}from"node:child_process";import{randomBytes as x}from"node:crypto";import{createServer as g}from"node:http";var d=t=>`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bluefyn film \xB7 ElevenLabs key</title>
<style>
  :root{color-scheme:light dark;--paper:#f5f5f5;--ink:#1c1919;--blue:#0035a6;--line:#d9d9d9}
  @media (prefers-color-scheme:dark){:root{--paper:#141313;--ink:#f5f5f5;--blue:#91cfff;--line:#333}}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--paper);color:var(--ink);font:16px/1.5 ui-sans-serif,system-ui,sans-serif}
  main{width:min(440px,calc(100vw - 32px))}
  h1{font-size:20px;margin:0 0 4px} p{margin:0 0 16px;opacity:.75}
  input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit;font:15px ui-monospace,monospace}
  button{margin-top:12px;width:100%;padding:12px;border:0;border-radius:10px;background:var(--blue);color:var(--paper);font-weight:600;font-size:15px;cursor:pointer}
  code{font-size:13px}
</style></head><body><main>${t}</main></body></html>`,m=t=>d(`<h1>ElevenLabs API key</h1>
<p>For Bluefyn films: narration, music and effects. Saved only on this computer, in <code>${f}</code>, readable only by you.
Find it at elevenlabs.io \u2192 Developers \u2192 API keys.</p>
<form method="post" action="/${t}"><input name="key" type="password" autocomplete="off" autofocus required placeholder="sk_\u2026">
<button>Save</button></form>`);async function v(t){try{let a=await fetch("https://api.elevenlabs.io/v1/user/subscription",{headers:{"xi-api-key":t},signal:AbortSignal.timeout(8e3)});return a.status===200?!0:a.status===401?!1:null}catch{return null}}async function L({minutes:t=10,open:a=!0}={}){let n=x(16).toString("hex"),p,y=new Promise(e=>p=e),i=g((e,o)=>{if(e.url!==`/${n}`){o.writeHead(404).end();return}if(e.method==="GET"){o.writeHead(200,{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}).end(m(n));return}if(e.method!=="POST"){o.writeHead(405).end();return}let s="";e.on("data",r=>{s+=r,s.length>4096&&e.destroy()}),e.on("end",async()=>{let r=new URLSearchParams(s).get("key")?.trim();if(!r){o.writeHead(400,{"content-type":"text/html; charset=utf-8"}).end(m(n));return}let c=await v(r);if(c===!1){o.writeHead(200,{"content-type":"text/html; charset=utf-8"}).end(d(`<h1>ElevenLabs refused that key</h1><p>Check it and paste it again.</p><a href="/${n}">Try again</a>`));return}h(r),o.writeHead(200,{"content-type":"text/html; charset=utf-8"}).end(d(`<h1>Saved</h1><p>${c?"ElevenLabs accepted the key. ":""}You can close this tab and go back to Claude.</p>`)),l({ok:!0,checked:c===!0})})}),b=setTimeout(()=>l({ok:!1,reason:`no key within ${t} minutes`}),t*6e4);function l(e){clearTimeout(b),i.close(),p(e)}await new Promise(e=>i.listen(0,"127.0.0.1",e));let u=`http://127.0.0.1:${i.address().port}/${n}`;if(a){let e=process.platform==="darwin"?"open":process.platform==="win32"?"explorer":"xdg-open";k(e,[u],{stdio:"ignore",detached:!0}).on("error",()=>{}).unref()}return{url:u,done:y}}export{L as a};
