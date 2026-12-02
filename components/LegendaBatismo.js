// Legenda do evento do tipo Batismo: as partes da celebração, na ordem
export const PARTES_BATISMO = [
  'Canto de Entrada',
  'O sinal da Cruz',
  'Aclamação do Evangelho',
  'Unção pré-batismal',
  'Canto para Procissão',
  'Batismos',
  'Procissão para acender as velas',
  'Veste Branca',
  'Unção pós Batismal',
  'Entrada de Nossa Senhora',
  'Consagração à Nossa Senhora',
  'Cantos durante as fotos',
  'Canto final'
];

export default function LegendaBatismo({ aberta = true }) {
  return (
    <details className="card" open={aberta} style={{ borderTopColor: 'var(--ouro)' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Legenda do batismo</summary>
      <ol style={{ margin: '8px 0 0', paddingLeft: 24 }}>
        {PARTES_BATISMO.map(p => <li key={p} style={{ margin: '2px 0' }}>{p}</li>)}
      </ol>
    </details>
  );
}
