// Sequências da missa (cantadas depois da segunda leitura, antes da Aclamação ao Evangelho).
// Obrigatórias: Domingo de Páscoa e Pentecostes. Facultativas: Corpus Christi e Nossa Senhora das Dores.
// O dia é reconhecido pelo nome da celebração (Liturgia Diária) e também pela data.

export function pascoa(ano) { // Páscoa (algoritmo de Meeus/Jones/Butcher)
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}
const mais = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const igual = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function sequenciaDoDia({ data, titulo = '', celebracao = '' }) {
  const t = (titulo + ' ' + celebracao).toLowerCase();
  const d = data ? new Date(data) : null;
  const ano = d ? d.getFullYear() : null;
  const P = ano ? pascoa(ano) : null;
  if (/domingo de p[áa]scoa|ressurrei[çc][ãa]o do senhor/.test(t) || (d && igual(d, P)))
    return { nome: 'Victimae paschali laudes (À vítima pascal)', obrigatoria: true };
  if (/pentecostes/.test(t) || (d && igual(d, mais(P, 49))))
    return { nome: 'Veni, Sancte Spiritus (Vinde, Espírito Santo)', obrigatoria: true };
  if (/corpus christi|corpo e sangue/.test(t) || (d && (igual(d, mais(P, 60)) || igual(d, mais(P, 63)))))
    return { nome: 'Lauda Sion (Louva, Sião, o Salvador)', obrigatoria: false };
  if (/nossa senhora das dores/.test(t) || (d && d.getMonth() === 8 && d.getDate() === 15))
    return { nome: 'Stabat Mater', obrigatoria: false };
  return null;
}
