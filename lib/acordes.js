// Acordes de violão: leitura da notação "X 0 2 2 1 0" (corda 6 grave → corda 1 aguda) e cálculo de barra e dedos

// "X 0 2 2 1 0" (ou "x02210") → [-1, 0, 2, 2, 1, 0]; null se inválido
export function lerCasas(txt) {
  let p = String(txt || '').trim().toUpperCase().split(/[\s,;-]+/).filter(Boolean);
  if (p.length === 1 && p[0].length === 6) p = p[0].split('');
  if (p.length !== 6) return null;
  const r = p.map(x => (x === 'X' ? -1 : /^\d{1,2}$/.test(x) ? Number(x) : NaN));
  return r.some(n => Number.isNaN(n) || n > 24) ? null : r;
}
export const textoCasas = c => c.map(n => (n < 0 ? 'X' : n)).join(' ');

// Dedos digitados à mão: "0 0 2 3 1 0" → [0,0,2,3,1,0]
export function lerDedos(txt) {
  const p = String(txt || '').trim().split(/[\s,;-]+/).filter(Boolean);
  if (p.length !== 6) return null;
  const r = p.map(x => (/^[0-4]$/.test(x) ? Number(x) : NaN));
  return r.some(Number.isNaN) ? null : r;
}

// Regra: com mais de 4 cordas pressionadas falta dedo, então o dedo 1 faz a pestana na casa mais baixa que se repete.
// Os demais dedos vão na ordem das casas (e, na mesma casa, da corda grave para a aguda).
export function calcularDedos(casas) {
  const dedos = [0, 0, 0, 0, 0, 0];
  const pres = casas.map((f, i) => ({ f, i })).filter(x => x.f > 0);
  if (!pres.length) return { dedos, barra: null };
  const menor = Math.min(...pres.map(x => x.f));
  const nasMenor = pres.filter(x => x.f === menor);
  let barra = null; let resto = pres;
  if (pres.length > 4 && nasMenor.length >= 2) {
    barra = { casa: menor, de: nasMenor[0].i, ate: nasMenor[nasMenor.length - 1].i };
    resto = pres.filter(x => x.f > menor);
    nasMenor.forEach(x => { dedos[x.i] = 1; });
  }
  let d = barra ? 2 : 1;
  resto.sort((a, b) => a.f - b.f || a.i - b.i).forEach(x => { dedos[x.i] = d <= 4 ? d : 0; d++; });
  return { dedos, barra };
}

// Barra e dedos finais: usa os dedos digitados à mão quando existirem
export function montarAcorde(casasTxt, dedosTxt) {
  const casas = lerCasas(casasTxt);
  if (!casas) return null;
  const auto = calcularDedos(casas);
  const manual = lerDedos(dedosTxt);
  if (!manual) return { casas, ...auto };
  // com dedos à mão, a barra é o dedo repetido na mesma casa
  let barra = null;
  for (let f = 1; f <= 24 && !barra; f++) {
    const idx = casas.map((c, i) => (c === f && manual[i] ? i : -1)).filter(i => i >= 0);
    const porDedo = {}; idx.forEach(i => { (porDedo[manual[i]] = porDedo[manual[i]] || []).push(i); });
    const rep = Object.values(porDedo).find(a => a.length >= 2);
    if (rep) barra = { casa: f, de: rep[0], ate: rep[rep.length - 1] };
  }
  return { casas, dedos: manual, barra };
}
