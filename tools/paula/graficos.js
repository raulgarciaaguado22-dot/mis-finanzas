/* ═══════════════ GRÁFICOS (app de Paula) ═══════════════
   Un solo componente para todos: escala con números redondos, barras o líneas, y las cifras al tocar o pasar por encima.
   g = {id, alto, ser:[{k,n,c}], filas:[{m, t, v:[…], act, meta, pie:[texto,valor]}], tipos:true|false} */
var GRAF={}, GRAF_NO={};
function grafTipo(){ try{ return localStorage.getItem('pau_graf')==='linea'?'linea':'barras'; }catch(e){ return 'barras'; } }
function escalaRedonda(mx){
  if(!(mx>0)) return {paso:25,n:4};
  var b=Math.pow(10,Math.floor(Math.log(mx/5)/Math.LN10)), paso=[1,2,2.5,5,10].map(function(x){ return x*b; }).filter(function(x){ return mx/x<=5; })[0];
  return {paso:paso,n:Math.max(2,Math.ceil(mx/paso-1e-9))};
}
function ejeEur(v){ return v.toLocaleString('es-ES',{useGrouping:'always',maximumFractionDigits:v%1?2:0})+' €'; }
function grafico(g){
  GRAF[g.id]=g;
  var S1=g.ser.filter(function(s){ return !GRAF_NO[s.k]; }), idx=g.ser.map(function(s,j){ return GRAF_NO[s.k]?-1:j; }).filter(function(j){ return j>=0; });
  var tipo=g.tipos&&grafTipo()==='linea'&&g.filas.filter(function(f){ return !f.fut; }).length>1?'linea':'barras', n=g.filas.length, vivos=g.filas.filter(function(f){ return !f.fut; }).length, mx=0;
  g.filas.forEach(function(f){ idx.forEach(function(j){ mx=Math.max(mx,f.v[j]||0); }); mx=Math.max(mx,f.meta||0); });
  var E=escalaRedonda(mx), tope=E.paso*E.n, y=function(v){ return Math.max(0,Math.min(100,(v||0)/tope*100)); }, x=function(i){ return (i+0.5)/n*100; };
  var act=g.filas.filter(function(f){ return f.act; })[0]||g.filas[Math.max(vivos,1)-1], ia=g.filas.indexOf(act);
  var h='<div class="gr '+tipo+(g.ser.length===1?' uno':'')+'" data-gr="'+g.id+'" style="--alto:'+(g.alto||250)+'px;--eje:'+(ejeEur(tope).length*6.4+14).toFixed(0)+'px">';
  if(g.tipos) h+='<div class="gr-cab"><div class="gr-ley">'+g.ser.map(function(s,j){
      return '<button data-gser="'+s.k+'" class="'+(GRAF_NO[s.k]?'no':'')+'" aria-pressed="'+!GRAF_NO[s.k]+'" title="Mostrar u ocultar"><i style="background:'+s.c+'"></i>'+esc(s.n)+' <b>'+eur0(act.v[j])+'</b></button>'; }).join('')+'</div>'+
    (vivos>1?'<div class="gr-tipo" role="group" aria-label="Tipo de gráfico">'+[['barras','Barras','<path d="M5 20v-7M12 20V5M19 20v-10"/>'],['linea','Líneas','<path d="M3 17l6-6 4 4 8-9"/>']].map(function(t){
      return '<button data-gtipo="'+t[0]+'" aria-pressed="'+(tipo===t[0])+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+t[2]+'</svg>'+t[1]+'</button>'; }).join('')+'</div>':'')+'</div>';
  h+='<div class="yc-area"><div class="yc-ejes">';
  for(var k=0;k<=E.n;k++) h+='<div class="yc-t'+(k?'':' cero')+'" style="bottom:'+(k/E.n*100)+'%"><span>'+ejeEur(k*E.paso)+'</span></div>';
  h+='</div>';
  if(tipo==='linea') h+='<svg class="gr-lin" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+idx.map(function(j){
      var d=g.filas.slice(0,vivos).map(function(f,i){ return (i?'L':'M')+x(i).toFixed(2)+' '+(100-y(f.v[j])).toFixed(2); }).join(' '), c=g.ser[j].c;
      return (idx.length===1?'<path class="area" d="'+d+' L'+x(vivos-1).toFixed(2)+' 100 L'+x(0).toFixed(2)+' 100 Z" style="fill:'+c+'"/>':'')+'<path d="'+d+'" style="stroke:'+c+'"/>'; }).join('')+'</svg>';
  h+='<div class="yc-cols">'+g.filas.map(function(f,i){
    var pos=i<n/2-0.5?' tras':' antes';
    return '<div class="yc-g'+(i===ia?' act':'')+'" tabindex="0" aria-label="'+esc(f.t+': '+g.ser.map(function(s,j){ return s.n+' '+eur(f.v[j]); }).join(', '))+'"><div class="yc-b">'+
      idx.map(function(j,q){ var v=f.v[j]||0, c=f.mal?'var(--bad)':g.ser[j].c;
        return f.fut?'':tipo==='linea'?'<u style="bottom:'+y(v).toFixed(2)+'%;background:'+c+'"></u>':'<i style="height:'+(v>0?Math.max(y(v),0.8):0).toFixed(2)+'%;background:'+c+';animation-delay:'+(i*25+q*40)+'ms"></i>'; }).join('')+
      (f.meta>0?'<i class="meta" style="bottom:'+y(f.meta).toFixed(2)+'%"></i>':'')+
      '</div><div class="yc-m">'+esc(f.m)+'</div><div class="yc-tip'+pos+'"><b>'+esc(f.t)+'</b>'+
      g.ser.map(function(s,j){ return '<div><span><i style="background:'+s.c+'"></i>'+esc(s.n)+'</span><span>'+eur(f.v[j])+'</span></div>'; }).join('')+
      (f.pie?'<div class="bal"><span>'+esc(f.pie[0])+'</span><span class="'+(f.pie[1]<0?'bad':'ok')+'">'+eur(f.pie[1])+'</span></div>':'')+'</div></div>'; }).join('')+'</div></div>';
  return h+(g.nota?'<p class="gr-nota">'+g.nota+'</p>':'')+'</div>';
}
var GRAF_SER=[{k:'ingresos',n:'Ingresos',c:'var(--s1)'},{k:'gastos',n:'Gastos',c:'var(--s2)'},{k:'ahorro',n:'Ahorro',c:'var(--s3)'}];
function filaMes(p,R){ return {fut:p.ini>hoy,m:p.nombre.slice(0,3),t:p.nombre+' '+p.anio,act:p===PER[S.p],v:[R.ingresos,R.gastos,R.ahorro],pie:['Balance',R.balance]}; }
function graficoAnual(rows){
  if(!rows.length) return '<div class="mut">Sin meses este año</div>';
  return grafico({id:'anual',tipos:true,alto:270,ser:GRAF_SER,filas:rows.map(function(x){ return filaMes(x.p,x.R); })});
}
/** Los últimos 12 meses hasta el que se está viendo, aunque cambie el año. */
function tarjetaEvolucion(){
  var L=PER.slice(Math.max(0,S.p-11),S.p+1); if(!L.length) return '';
  return '<div class="card"><div class="row"><b>📈 Evolución</b><span class="mut" style="font-size:12.5px">'+(L.length>1?'últimos '+L.length+' meses':L[0].nombre)+(esPC()?' · de nómina a nómina':'')+'</span></div>'+
    grafico({id:'evol',tipos:true,alto:esPC()?250:220,ser:GRAF_SER,filas:L.map(function(p){ return filaMes(p,calc(p)); })})+'</div>';
}
function graficoSemanas(R,now){
  return grafico({id:'semanas',alto:esPC()?230:160,ser:[{k:'ocio',n:'Gastado',c:'var(--acc)'}],
    filas:R.sem.slice(0,R.semW||5).map(function(v,i){ var a=R.semA[i]; return {m:'S'+(i+1),t:'Semana '+(i+1),act:i+1===now,v:[v],meta:Math.max(0,a||0),mal:v>a+0.005,pie:[v>a+0.005?'Te has pasado':'Te queda',Math.round((a-v)*100)/100]}; }),
    nota:'La línea discontinua es lo que te toca cada semana.'});
}
document.addEventListener('click',function(e){
  var t=e.target.closest&&e.target.closest('[data-gtipo],[data-gser]'); if(!t) return; e.stopPropagation(); e.preventDefault();
  if(t.dataset.gtipo){ try{ localStorage.setItem('pau_graf',t.dataset.gtipo); }catch(x){} }
  else { var k=t.dataset.gser; if(GRAF_NO[k]) delete GRAF_NO[k]; else if(Object.keys(GRAF_NO).length<2) GRAF_NO[k]=1; else GRAF_NO={}; }
  [].forEach.call(document.querySelectorAll('[data-gr]'),function(el){ var g=GRAF[el.dataset.gr]; if(g&&g.tipos) el.outerHTML=grafico(g); });
},true);
