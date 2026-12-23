'use client';
import { dataLonga } from '@/lib/util';

// Ano litúrgico (A, B ou C): começa no 1º domingo do Advento (4 domingos antes do Natal)
export function anoLiturgico(dataHora) {
  const d = new Date(dataHora); const y = d.getFullYear();
  const natal = new Date(y, 11, 25); const sem = natal.getDay();
  const advento = new Date(y, 11, 25 - (sem === 0 ? 7 : sem) - 21); // domingo anterior ao Natal menos 3 semanas
  const inicio = new Date(d.getFullYear(), d.getMonth(), d.getDate()) >= advento ? y : y - 1;
  return ['A', 'B', 'C'][inicio % 3];
}
// Só estes momentos entram na mensagem, na ordem da missa
const MOMENTOS_DA_MENSAGEM = ['entrada', 'ato penitencial', 'glória', 'ofertório', 'santo', 'cordeiro', 'comunhão', 'ação de graças', 'saída'];

// Monta o texto: só a lista "Momento - música - autor"
export function mensagemDasMusicas(celebracao, itens, musicas) {
  const porId = Object.fromEntries((musicas || []).map(m => [m.id, m]));
  const linhas = (itens || [])
    .filter(i => MOMENTOS_DA_MENSAGEM.includes((i.momento || '').trim().toLowerCase()))
    .map(i => {
      const m = porId[i.musica_id];
      const quem = m ? [m.nome, m.artista].filter(Boolean).join(' - ') : 'a definir';
      return `${i.momento} - ${quem}`;
    });
  const cab = celebracao?.data_hora
    ? [dataLonga(celebracao.data_hora), [celebracao.titulo, celebracao.tempo, 'Ano ' + anoLiturgico(celebracao.data_hora)].filter(Boolean).join(', '), ''].join('\n')
    : '';
  return cab + linhas.join('\n');
}

// Botão ao lado do link para convidados: abre o WhatsApp com a mensagem pronta; você escolhe o destinatário lá
export default function EnviarMusicas({ celebracao, itens, musicas }) {
  const texto = mensagemDasMusicas(celebracao, itens, musicas);
  return (
    <a className="botao sec" style={{ textDecoration: 'none', minHeight: 32, padding: '2px 10px', fontSize: '.85rem', display: 'inline-flex', alignItems: 'center' }} href={'https://wa.me/?text=' + encodeURIComponent(texto)} target="_blank" rel="noreferrer">💬 Enviar músicas</a>
  );
}
