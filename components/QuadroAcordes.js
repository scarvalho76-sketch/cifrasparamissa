'use client';
import { useMemo } from 'react';
import DiagramaAcorde from '@/components/DiagramaAcorde';
import { extrairAcordes, chaveAcorde, acordeOpenD } from '@/lib/acordes';
import { ehLinhaDeAcordes, ehAcorde, transporAcorde } from '@/lib/musica';

export const AFINACOES = [['normal', 'Normal'], ['meio', 'Meio tom abaixo'], ['opend', 'Open D']];

// Quadro no fim da cifra: um diagrama para cada acorde da música, na afinação escolhida.
// texto = cifra como está na tela (formas, já com o capotraste); capo = casas do capotraste usadas na tela; mapa = banco de acordes por chave
export default function QuadroAcordes({ texto, capo = 0, mapa, afinacao, onAfinacao }) {
  const nomes = useMemo(() => extrairAcordes(texto, ehLinhaDeAcordes, ehAcorde), [texto]);
  const itens = useMemo(() => nomes.map(n => {
    if (afinacao === 'opend') { // acorde real (forma + capo), calculado para a Open D
      const real = capo ? transporAcorde(n, capo) : n;
      const salvo = mapa?.[chaveAcorde(real)]; // forma da Open D gravada à mão em Configurações → Acordes, se houver
      const g = salvo?.casas_open_d ? { casas: salvo.casas_open_d, dedos: salvo.dedos_open_d } : acordeOpenD(real);
      return { nome: real, casas: g?.casas, dedos: g?.dedos };
    }
    const a = mapa?.[chaveAcorde(n)];
    return { nome: n, casas: a?.casas, dedos: a?.dedos };
  }), [nomes, afinacao, capo, mapa]);
  if (!nomes.length) return null;
  return (
    <div className="quadro-acordes">
      <div className="qa-topo">
        <strong>Acordes da música</strong>
        <div className="qa-seg" role="group" aria-label="Afinação do violão">
          {AFINACOES.map(([k, t]) => <button key={k} type="button" className={'chip' + (afinacao === k ? ' on' : '')} aria-pressed={afinacao === k} onClick={() => onAfinacao(k)}>{t}</button>)}
        </div>
      </div>
      {afinacao === 'meio' && <p className="mut qa-aviso">Violão meio tom abaixo → <strong>capotraste na {capo + 1}ª casa</strong>{capo ? ` (${capo} da música + 1 da afinação)` : ''}. As figuras são as mesmas.</p>}
      {afinacao === 'opend' && <p className="mut qa-aviso">Open D (D A D F♯ A D): acordes no tom real{capo ? ', sem capotraste' : ''}.</p>}
      <div className="qa-grade">
        {itens.map(x => (
          <div key={x.nome} className="qa-item">
            <span className="qa-nome">{x.nome}</span>
            {x.casas ? <DiagramaAcorde casas={x.casas} dedos={x.dedos} /> : <span className="mut qa-sem">sem quadro</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
