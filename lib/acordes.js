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

// ───────── Nomes de acordes: leitura e comparação com o banco ─────────
const NOTAS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = (l, a) => (NOTAS[l] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + 12) % 12;

// Sufixos equivalentes: maj7 = 7M, sus4 = 4, sus2 = 2, add9 = 9, min = m
function sufixoPadrao(s) {
  let x = String(s || '').replace(/[()]/g, '');
  x = x.replace(/^(maj7|Maj7|M7|7\+)$/, '7M').replace(/^(sus4|sus)$/, '4').replace(/^sus2$/, '2').replace(/^add9$/, '9').replace(/^(min|-)/, 'm').replace(/^(º|°)$/, 'dim');
  return x;
}
export function lerNomeAcorde(nome) {
  const m = String(nome || '').trim().match(/^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/);
  if (!m) return null;
  return { raiz: pc(m[1], m[2]), sufixo: sufixoPadrao(m[3]), baixo: m[4] ? pc(m[4], m[5]) : null };
}
export const chaveAcorde = nome => { const a = lerNomeAcorde(nome); return a ? `${a.raiz}|${a.sufixo}|${a.baixo ?? ''}` : null; };

// Acordes que aparecem na cifra, sem repetir, na ordem em que surgem (precisa de ehLinhaDeAcordes/ehAcorde de lib/musica)
export function extrairAcordes(texto, ehLinhaDeAcordes, ehAcorde) {
  const vistos = new Set(); const lista = [];
  for (const linha of String(texto || '').split('\n')) {
    if (!ehLinhaDeAcordes(linha)) continue;
    for (const bruto of linha.split(/[\s|]+/)) {
      const t = bruto.replace(/[.,;]+$/, '');
      if (!t || !ehAcorde(t) || vistos.has(t)) continue;
      vistos.add(t); lista.push(t);
    }
  }
  return lista;
}

// ───────── Open D (D A D F# A D): acordes calculados a partir das notas ─────────
export const OPEN_D = [2, 9, 2, 6, 9, 2]; // corda 6 → 1
const INTERVALOS = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], '7M': [0, 4, 7, 11], m7: [0, 3, 7, 10], 4: [0, 5, 7], 2: [0, 2, 7], 9: [0, 2, 4, 7],
  dim: [0, 3, 6], 'm7b5': [0, 3, 6, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], '+': [0, 4, 8], aug: [0, 4, 8], 5: [0, 7], 74: [0, 5, 7, 10], '7(4)': [0, 5, 7, 10], m9: [0, 2, 3, 7, 10] };

// Menor número de dedos: com pestana na casa mais baixa (se nada solto ou abafado no meio dela) ou sem pestana
function melhorDedos(casas) {
  const pres = casas.map((f, i) => ({ f, i })).filter(x => x.f > 0);
  const dedos = [0, 0, 0, 0, 0, 0];
  if (!pres.length) return { dedos, n: 0 };
  const menor = Math.min(...pres.map(x => x.f));
  const nasMenor = pres.filter(x => x.f === menor);
  const de = nasMenor[0].i, ate = nasMenor[nasMenor.length - 1].i;
  const limpo = casas.slice(de, ate + 1).every(f => f >= menor);
  let barra = nasMenor.length >= 2 && limpo && pres.length > 1 + (pres.length - nasMenor.length);
  barra = barra && 1 + (pres.length - nasMenor.length) < pres.length;
  const resto = barra ? pres.filter(x => x.f > menor) : pres;
  if (barra) nasMenor.forEach(x => { dedos[x.i] = 1; });
  let d = barra ? 2 : 1;
  resto.sort((a, b) => a.f - b.f || a.i - b.i).forEach(x => { dedos[x.i] = d <= 4 ? d : 0; d++; });
  return { dedos, n: barra ? 1 + resto.length : pres.length };
}

// Melhor posição do acorde na Open D; devolve { casas: 'X 0 2 …', dedos: '0 0 …' } ou null
export function acordeOpenD(nome) {
  const a = lerNomeAcorde(nome);
  const iv = a && INTERVALOS[a.sufixo];
  if (!iv) return null;
  const tons = iv.map(x => (a.raiz + x) % 12);
  const baixo = a.baixo ?? a.raiz;
  const tem4 = tons.length >= 4;
  let melhor = null;
  const atual = [];
  function rec(c) {
    if (c === 6) {
      const tocadas = atual.map((f, i) => (f >= 0 ? i : -1)).filter(i => i >= 0);
      if (tocadas.length < Math.min(4, tons.length + 1)) return;
      // cordas tocadas seguidas e a mais grave é o baixo
      if (tocadas[tocadas.length - 1] - tocadas[0] + 1 !== tocadas.length) return;
      if ((OPEN_D[tocadas[0]] + atual[tocadas[0]]) % 12 !== baixo) return;
      const notas = new Set(tocadas.map(i => (OPEN_D[i] + atual[i]) % 12));
      if (!tons.every((t, k) => notas.has(t) || (tem4 && k === 2 && iv[k] === 7))) return; // 7ª/9ª: a quinta pode faltar
      const pres = atual.filter(f => f > 0);
      if (pres.length && Math.max(...pres) - Math.min(...pres) > 3) return;
      const { dedos, n } = melhorDedos(atual);
      if (n > 4) return;
      const maior = pres.length ? Math.max(...pres) : 0;
      const custo = n * 3 + maior * 0.7 + (6 - tocadas.length) * 2 + (pres.length ? Math.min(...pres) * 0.3 : 0);
      if (!melhor || custo < melhor.custo) melhor = { custo, casas: [...atual], dedos };
      return;
    }
    for (let f = -1; f <= 10; f++) {
      if (f >= 0 && !tons.includes((OPEN_D[c] + f) % 12)) continue;
      atual[c] = f; rec(c + 1);
    }
  }
  rec(0);
  return melhor && { casas: textoCasas(melhor.casas), dedos: melhor.dedos.join(' ') };
}
