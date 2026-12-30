'use client';
import { montarAcorde } from '@/lib/acordes';

// Quadro de acordes de violão desenhado a partir das casas (6 cordas, 5 casas visíveis)
export default function DiagramaAcorde({ casas, dedos, largura = 84 }) {
  const a = montarAcorde(casas, dedos);
  if (!a) return <span className="mut">Notação inválida</span>;
  const press = a.casas.filter(f => f > 0);
  const maior = press.length ? Math.max(...press) : 0;
  const inicio = maior <= 5 ? 1 : Math.min(...press);
  const W = 84, H = 124, x0 = 16, dx = 11.2, y0 = 16, dy = 15, yb = y0 + 5 * dy + 14;
  const yCasa = f => y0 + (f - inicio) * dy + dy / 2;
  const cor = 'currentColor', fraco = 'var(--mut, #7a6f5c)';
  const branco = { fill: 'var(--card, #fff)' };
  return (
    <svg style={{ color: 'var(--ink, #1d1a16)' }} width={largura} height={largura * H / W} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={'Acorde: ' + a.casas.map(n => (n < 0 ? 'X' : n)).join(' ')}>
      {[0, 1, 2, 3, 4, 5].map(i => <line key={'c' + i} x1={x0 + i * dx} y1={y0} x2={x0 + i * dx} y2={y0 + 5 * dy} stroke="currentColor" strokeWidth="1" />)}
      {[0, 1, 2, 3, 4, 5].map(j => <line key={'f' + j} x1={x0} y1={y0 + j * dy} x2={x0 + 5 * dx} y2={y0 + j * dy} stroke="currentColor" strokeWidth={j === 0 && inicio === 1 ? 3 : 1} />)}
      {inicio > 1 && <text x={x0 - 6} y={y0 + dy / 2 + 3} fontSize="9" textAnchor="end" style={{ fill: fraco }} fontFamily="system-ui">{inicio}ª</text>}
      {a.barra && <rect x={x0 + a.barra.de * dx - 5} y={yCasa(a.barra.casa) - 5} width={(a.barra.ate - a.barra.de) * dx + 10} height="10" rx="5" fill={cor} />}
      {a.barra && <text x={x0 + a.barra.ate * dx} y={yCasa(a.barra.casa) + 3} fontSize="8.5" textAnchor="middle" style={branco} fontFamily="system-ui" fontWeight="700">1</text>}
      {a.casas.map((f, i) => {
        const x = x0 + i * dx;
        const naBarra = a.barra && f === a.barra.casa;
        return (
          <g key={i}>
            {f > 0 && !naBarra && (<>
              <circle cx={x} cy={yCasa(f)} r="5.2" fill={cor} />
              {a.dedos[i] > 0 && <text x={x} y={yCasa(f) + 3.2} fontSize="8.5" textAnchor="middle" style={branco} fontFamily="system-ui" fontWeight="700">{a.dedos[i]}</text>}
            </>)}
            {f < 0 && <text x={x} y={yb + 3} fontSize="10" textAnchor="middle" style={{ fill: fraco }} fontFamily="system-ui">×</text>}
            {f === 0 && <circle cx={x} cy={yb} r="3" fill="none" style={{ stroke: fraco }} />}
          </g>
        );
      })}
    </svg>
  );
}
