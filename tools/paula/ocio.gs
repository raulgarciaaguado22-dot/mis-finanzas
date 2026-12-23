function avisoOcio_(w, exacto) {          // Paula: dos avisos por semana como mucho, al 80 % y al agotarse
  try {
    var p = PropertiesService.getScriptProperties(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    var nivel = function (x) { var g = +x.semana_llevas, t = +x.semana_toca; return x.espera || !(g > 0.004) ? 0 : g >= t - 0.004 ? 2 : g >= OCIO_AVISO_ * t - 0.004 ? 1 : 0; };
    var ya = function (x) { var a = String(p.getProperty('AVISO_OCIO') || '').split('|'); return a[0] === String(x.cobro) && a[1] === String(x.semana_n) ? +a[2] || 0 : 0; };
    if (!exacto) {
      if (String(w.semana_fin || '') >= hoy && nivel(w) <= ya(w)) return;
      w = CALC_.cifras(leerTodo_());
    }
    if (!w) return;
    var n = nivel(w), antes = ya(w);
    if (n !== antes) p.setProperty('AVISO_OCIO', w.cobro + '|' + w.semana_n + '|' + n);   // si borras el gasto, podrá avisar otra vez
    if (n <= antes) return;
    var q = r2_(w.semana_queda), f = String(w.semana_fin).split('-'), dia = f[2] + '/' + f[1], mes = w.mes_queda > 0.004 ? ' En todo el mes te quedan ' + eur_(w.mes_queda) + '.' : '';
    avisoMandar_({ v: 'inicio', t: n === 1 ? '🍿 Ojo: te quedan ' + eur_(q) + ' de ocio' : '🛑 Se ha acabado el ocio de esta semana',
      b: n === 1 ? 'Son para llegar hasta el ' + dia + '.' + mes : (q < -0.004 ? 'Te has pasado ' + eur_(-q) + ': se descuenta de las próximas semanas.' : 'Hasta el ' + dia + ' toca plan gratis 😉') + mes });
  } catch (e) { console.error('aviso de ocio: ' + e.message); }
}
