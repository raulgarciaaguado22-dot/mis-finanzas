// Servidor de pruebas: sirve App.html con google.script.run imitado y ejecuta Codigo.gs (gas_mock) con tus datos.
// node test/servidor_prueba.js /ruta/datos [puerto]   ·   POST /reset vuelve a cargar los datos de disco.
const http = require('http'), fs = require('fs'), path = require('path'), M = require('./gas_mock');
const dir = process.argv[2] || '/home/claude/data', puerto = +process.argv[3] || 8765;
let G = M(dir, { hoy: process.env.HOY || '2026-12-20', sesionReal: !!process.env.SESION_REAL });
const SHIM = `<script>window.__llamadas=[];window.google={script:{get run(){var ok=null,ko=null,p;var b={withSuccessHandler:function(f){ok=f;return p;},withFailureHandler:function(f){ko=f;return p;}};
p=new Proxy(b,{get:function(o,k){if(k in o)return o[k];return function(){var a=[].slice.call(arguments);window.__llamadas.push(k);
fetch('/call',{method:'POST',body:JSON.stringify({fn:k,args:a})}).then(function(r){return r.json();}).then(function(r){if(r&&r.__error){if(ko)ko(new Error(r.__error));}else if(ok)ok(r);}).catch(function(e){if(ko)ko(e);});};}});return p;}}};</script>`;
http.createServer((q, r) => {
  let b = ''; q.on('data', c => b += c); q.on('end', () => {
    try {
      if (q.url === '/' || q.url.startsWith('/?')) {
        // La app instalable tal cual (index.html), sin la CSP (que solo deja hablar con Google) y con el puente imitado
        let h = fs.readFileSync(path.join(__dirname, '..', process.env.APP || '', 'index.html'), 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
        const k = h.indexOf('<script>\n"use strict";\n/* ═══════════════ utilidades');
        h = h.slice(0, k) + SHIM + h.slice(k);
        r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(h);
      }
      if (q.url === '/reset') { G = M(dir, { hoy: process.env.HOY || '2026-12-20', sesionReal: !!process.env.SESION_REAL }); r.writeHead(200); return r.end('ok'); }
      if (q.url === '/hojas') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify(G.hojas)); }
      if (q.url === '/call') {
        const { fn, args } = JSON.parse(b); let out;
        // como el servidor real: solo las acciones de la lista blanca
        if (!G.run('Object.keys(apiFunciones_())').includes(fn)) { console.error('NO PERMITIDA: ' + fn); r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ ok: false, error: 'Acción no permitida' })); }
        try { out = G.call(fn, args); } catch (e) { out = { __error: String(e && e.stack || e) }; console.error(fn, e); }
        r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify(out === undefined ? null : out));
      }
      const est = path.join(__dirname, '..', process.env.APP || '', q.url.split('?')[0].replace(/\.\./g, ''));
      if (/^\/(sw\.js|manifest\.webmanifest|icons\/[\w.-]+)$/.test(q.url.split('?')[0]) && fs.existsSync(est)) {
        r.writeHead(200, { 'Content-Type': q.url.endsWith('.js') ? 'text/javascript' : q.url.endsWith('.png') ? 'image/png' : 'application/manifest+json' }); return r.end(fs.readFileSync(est));
      }
      r.writeHead(404); r.end();
    } catch (e) { r.writeHead(500); r.end(String(e)); }
  });
}).listen(puerto, () => console.log('servidor de pruebas en http://localhost:' + puerto));
