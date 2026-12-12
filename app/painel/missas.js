'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { linkWhatsApp } from '@/lib/whatsapp';
import { lerTom } from '@/lib/musica';
import { dataLonga, dataCurta, fmtData, fmtHora, juntarDataHora, TEMPOS, buscarLiturgia, ehAclamacao, tempoDaLiturgia, serveNoTempo, chave } from '@/lib/util';
import { lembretesDoDia, musicasDoLembrete, ehMissaEspecial, missasParecidas } from '@/lib/lembretes';
import { sequenciaDoDia } from '@/lib/sequencias';
import { Editor } from './biblioteca';
import { melodiasDoSalmo, obsDoSalmo } from '@/lib/salmo';
import ConferirSalmo from '@/components/ConferirSalmo';
import CampoDataHora from './campoData';
import LeiturasDoDia from './leituras';
import { ehConta } from '@/lib/conta';
import ConviteBotao from '@/components/ConviteBotao';
import EnviarMusicas from '@/components/EnviarMusicas';
import { linkPessoal } from './musicos';

const SEM_GLORIA = ['Advento', 'Quaresma'];

// Grava a ordem atual dos itens (10, 20, 30…)
async function renumerar(itens) {
  await Promise.all(itens.map((it, i) => it.ordem === (i + 1) * 10 ? null : supabase.from('missa_itens').update({ ordem: (i + 1) * 10 }).eq('id', it.id)));
}

// Lembretes de devoção da data (primeira sexta-feira do mês, dias de santos), com músicas da Biblioteca
function AvisosDoDia({ data, musicas = [] }) {
  const lista = lembretesDoDia(data);
  if (!lista.length) return null;
  return lista.map(l => {
    const sugeridas = musicasDoLembrete(l, musicas);
    return (
      <div key={l.titulo} className="aviso-coracao">
        <strong>{l.icone} {l.titulo}</strong> · {l.texto}
        {sugeridas.length > 0 && <div className="mut" style={{ fontSize: '.85rem', marginTop: 4 }}>
          Na Biblioteca: {sugeridas.slice(0, 8).map(m => m.nome).join(' · ')}{sugeridas.length > 8 ? ` e mais ${sugeridas.length - 8}` : ''}</div>}
      </div>
    );
  });
}

function NovaMissa({ anteriores, onCriada, onCancelar, dataInicial, musicas }) {
  const ultimo = anteriores[0];
  const [f, setF] = useState({ data: dataInicial || '', hora: '', titulo: '', local: ultimo?.local || '', tempo: 'Tempo Comum', obs: '', base: '' });
  const [msg, setMsg] = useState('');
  const [lit, setLit] = useState(null); // liturgia do dia (CNBB)
  const autoTitulo = useRef('');
  const [buscando, setBuscando] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const [verTodas, setVerTodas] = useState(false);
  // Copiar músicas de outra missa só nas missas específicas (solenidades, festas, Fiéis Defuntos, dias de santos),
  // e só das anteriores da mesma celebração (com opção de ver todas)
  const diaNova = juntarDataHora(f.data, f.hora || '12:00');
  const especial = !!diaNova && ehMissaEspecial({ data: diaNova, titulo: f.titulo, tempo: f.tempo, celebracao: lit?.celebracao || '' });
  const parecidas = especial ? missasParecidas(anteriores, { data: diaNova, titulo: f.titulo || lit?.celebracao || '' }) : [];
  const opcoesCopia = verTodas ? anteriores.slice(0, 30) : parecidas.slice(0, 30);
  useEffect(() => { if (!especial && f.base) setF(x => ({ ...x, base: '' })); }, [especial]);

  // Ao completar a data, consulta a Liturgia Diária e sugere celebração e tempo litúrgico
  useEffect(() => {
    const dia = juntarDataHora(f.data, f.hora || '12:00');
    setLit(null);
    if (!dia) return;
    let vivo = true; setBuscando(true);
    buscarLiturgia(dia, true).then(l => {
      if (!vivo) return; setBuscando(false); setLit(l || false);
      // o nome da celebração preenchido automaticamente acompanha a troca de data (o digitado à mão fica)
      const auto = autoTitulo.current; autoTitulo.current = l?.celebracao || '';
      setF(x => ({ ...x, titulo: !x.titulo || x.titulo === auto ? (l?.celebracao || '') : x.titulo, tempo: (l && tempoDaLiturgia(l)) || x.tempo }));
    });
    return () => { vivo = false; };
  }, [f.data]);

  async function criar() {
    setMsg('');
    const quando = juntarDataHora(f.data, f.hora);
    if (!quando) return setMsg('Informe a data (dd/mm/aaaa) e a hora (hh:mm).');
    const { data: c, error } = await supabase.from('missa_celebracoes')
      .insert({ data_hora: quando.toISOString(), titulo: f.titulo.trim(), local: f.local.trim(), tempo: f.tempo, obs: f.obs.trim() })
      .select().single();
    if (error) return setMsg('Não foi possível criar: ' + error.message);
    let itens = [];
    if (f.base) {
      const { data } = await supabase.from('missa_itens').select('momento, ordem, musica_id, oracao_id, tom, obs, capo').eq('celebracao_id', f.base).order('ordem');
      itens = (data || []).map(i => ({ ...i, celebracao_id: c.id }));
      const { data: esc } = await supabase.from('missa_escalas').select('musico_id, instrumento').eq('celebracao_id', f.base);
      if (esc?.length) await supabase.from('missa_escalas').insert(esc.map(e => ({ ...e, celebracao_id: c.id })));
    } else {
      const { data } = await supabase.from('missa_momentos').select('nome, ordem').eq('ativo', true).eq('padrao', true).order('ordem');
      itens = (data || []).filter(m => !(SEM_GLORIA.includes(f.tempo) && m.nome.trim().toLowerCase() === 'glória'))
        .map((m, i) => ({ celebracao_id: c.id, momento: m.nome, ordem: (i + 1) * 10 }));
      // Páscoa e Pentecostes: a Sequência é obrigatória e entra sozinha, depois das leituras e antes da Aclamação
      if (sequenciaDoDia({ data: c.data_hora, titulo: f.titulo, celebracao: lit?.celebracao })?.obrigatoria && !itens.some(i => /^sequ/i.test(i.momento))) {
        const k = itens.findIndex(i => /^aclama/i.test(i.momento));
        itens.splice(k >= 0 ? k : itens.length, 0, { celebracao_id: c.id, momento: 'Sequência', ordem: 0 });
        itens = itens.map((i, n) => ({ ...i, ordem: (n + 1) * 10 }));
      }
    }
    // Antífona da Aclamação ao Evangelho do dia (substitui a da missa copiada)
    const verso = lit?.aclamacao?.verso;
    // todas as linhas com os mesmos campos (o banco não aceita observação vazia como nula)
    itens = itens.map(i => ({ ...i, obs: verso && ehAclamacao(i.momento) ? verso : (i.obs || '') }));
    if (itens.length) await supabase.from('missa_itens').insert(itens);
    onCriada(c.id);
  }

  return (
    <div className="card">
      <h2>Nova missa</h2>
      <div className="grade2">
        <CampoDataHora data={f.data} hora={f.hora} onData={v => setF(x => ({ ...x, data: v }))} onHora={v => setF(x => ({ ...x, hora: v }))} />
        <div><label>Igreja / comunidade</label><input value={f.local} onChange={set('local')} /></div>
        <div><label>Celebração (opcional)</label><input value={f.titulo} onChange={set('titulo')} placeholder="Ex.: 30º Domingo do Tempo Comum" /></div>
        <div>
          <label>Tempo litúrgico</label>
          <select value={f.tempo} onChange={set('tempo')} style={{ width: '100%' }}>{TEMPOS.map(t => <option key={t}>{t}</option>)}</select>
        </div>
      </div>
      {buscando && <p className="mut" style={{ marginTop: -6 }}>Consultando a Liturgia Diária…</p>}
      {lit && <p className="okmsg" style={{ marginTop: -6 }}>Liturgia Diária: {lit.celebracao}{lit.cor ? ` · cor ${lit.cor}` : ''}{lit.aclamacao?.verso ? ' · antífona da Aclamação encontrada' : ''}</p>}
      <AvisosDoDia data={juntarDataHora(f.data, f.hora || '12:00')} musicas={musicas} />
      {lit === false && <p className="mut" style={{ marginTop: -6 }}>Não foi possível consultar a Liturgia Diária deste dia; preencha à mão.</p>}
      {(lit?.leituras?.length > 0 || lit?.salmo) && <div style={{ margin: '0 0 12px' }}><LeiturasDoDia leituras={lit.leituras} salmo={lit.salmo} /></div>}
      {especial && <>
        <label>Começar com</label>
        <select value={f.base} onChange={set('base')} style={{ width: '100%' }}>
          <option value="">Os momentos automáticos (aba Momentos)</option>
          {opcoesCopia.map(a => <option key={a.id} value={a.id}>Copiar músicas de: {dataCurta(a.data_hora)}{a.titulo ? ' · ' + a.titulo : ''}{a.local ? ' · ' + a.local : ''}</option>)}
        </select>
        <p className="mut" style={{ marginTop: -6, fontSize: '.85rem' }}>
          {verTodas ? 'Mostrando todas as missas anteriores. ' : parecidas.length ? `${parecidas.length === 1 ? 'Missa anterior' : 'Missas anteriores'} desta mesma celebração. ` : 'Ainda não há missa anterior desta celebração para copiar. '}
          <button type="button" className="sec mini" onClick={() => setVerTodas(v => !v)}>{verTodas ? 'Só desta celebração' : 'Ver todas'}</button>
        </p>
      </>}
      {!f.base && SEM_GLORIA.includes(f.tempo) && <p className="mut" style={{ marginTop: -6 }}>No {f.tempo} o Glória não entra automaticamente (dá para acrescentar depois).</p>}
      <label>Observações</label><input value={f.obs} onChange={set('obs')} />
      {msg && <p className="err">{msg}</p>}
      <div className="row" style={{ justifyContent: 'flex-start' }}>
        <button onClick={criar}>Criar missa</button>
        <button className="sec" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

// Busca na Liturgia Diária (CNBB) o verso da Aclamação ao Evangelho do dia da missa
function BuscarAntifona({ data, onAchou }) {
  const [estado, setEstado] = useState('');
  async function buscar() {
    setEstado('Consultando…');
    const l = await buscarLiturgia(data);
    if (!l?.aclamacao?.verso) return setEstado('Não encontrei a antífona deste dia.');
    onAchou(l.aclamacao.verso); setEstado(`✓ ${l.aclamacao.referencia || 'Antífona do dia'}`);
  }
  return (
    <div className="row" style={{ justifyContent: 'flex-start', gap: 6, marginBottom: 4 }}>
      <button className="sec mini" onClick={buscar}>Buscar antífona do dia (CNBB)</button>
      {estado && <span className={estado.startsWith('✓') ? 'okmsg' : 'mut'} style={{ fontSize: '.85rem' }}>{estado}</span>}
    </div>
  );
}

// Momento sem música: a prece é escolhida da lista de Configurações › Orações
const ehPrece = m => /^prece/i.test(m || '');

function Item({ it, n, total, numero, data, tempo, musicas, porMomento, indicadas, momentoId, salmoDia, preces, onMudar, onTirar, onDuplicar }) {
  const [doYoutube, setDoYoutube] = useState(false);
  const [todosSalmos, setTodosSalmos] = useState(false);
  // Momento Prece: em vez de música, escolhe-se uma prece cadastrada em Configurações › Orações
  if (ehPrece(it.momento)) {
    const escolhida = preces.find(x => x.id === it.oracao_id);
    return (
      <div className="item">
        <div className="item-cab">
          <span className="item-mom">{it.momento}</span>
          <span className="row" style={{ gap: 4 }}>
            <button className="sec mini" onClick={onDuplicar} title="Mais uma prece neste momento">+1</button>
            <button className="sec mini" onClick={onTirar} aria-label="Tirar este momento">✕</button>
          </span>
        </div>
        <select value={it.oracao_id || ''} onChange={e => onMudar({ oracao_id: e.target.value ? Number(e.target.value) : null })} style={{ width: '100%' }}>
          <option value="">{preces.length ? '— escolher prece —' : '— nenhuma prece cadastrada —'}</option>
          {preces.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
        {it.oracao_id && !escolhida && <div className="falta">Esta prece não está mais disponível. Escolha outra.</div>}
        {!preces.length && <div className="falta">Cadastre as preces em Configurações › Orações.</div>}
      </div>
    );
  }
  const m = musicas.find(x => x.id === it.musica_id);
  // Só as músicas marcadas na Biblioteca para este momento
  const doMomento = indicadas[it.momento.toLowerCase()] || new Set();
  // do momento e do tempo litúrgico da missa (músicas sem tempo marcado servem em todos)
  let marcadas = musicas.filter(x => doMomento.has(x.id) && serveNoTempo(x, tempo, data));
  // Salmo: só as melodias já cadastradas para o salmo do dia (pelo refrão ou pelo número), não a lista toda
  const ehSalmo = /^salmo/i.test(it.momento);
  const doDia = ehSalmo && salmoDia && !todosSalmos ? melodiasDoSalmo(musicas.filter(x => doMomento.has(x.id)), salmoDia) : null;
  if (doDia) marcadas = doDia.map(d => ({ ...d.musica, outroRefrao: d.tipo === 'numero' }));
  // a música já escolhida continua visível mesmo que tenha sido desmarcada deste momento ou tempo
  const foraDaLista = m && !marcadas.some(x => x.id === m.id);
  const tomEfetivo = it.tom || m?.tom_padrao || m?.tom_original || '';
  return (
    <div className="item">
      <div className="item-cab">
        <span className="item-mom">{numero ? numero + '. ' : ''}{it.momento}{m?.cancao_nova && <span className="chip on" style={{ cursor: 'default', marginLeft: 8, fontSize: '.75rem' }}>★ Canção Nova</span>}</span>
        <span className="row" style={{ gap: 4 }}>
          <button className="sec mini" onClick={onDuplicar} title="Mais uma música neste momento">+1</button>
          <button className="sec mini" onClick={onTirar} aria-label="Tirar este momento">✕</button>
        </span>
      </div>
      <div className="item-campos">
        <select value={it.musica_id || ''} onChange={e => onMudar({ musica_id: e.target.value || null, tom: '' })} style={{ width: '100%' }}>
          <option value="">{doDia ? (marcadas.length ? '— escolher melodia do salmo de hoje —' : '— nenhuma melodia para o salmo de hoje —') : marcadas.length ? '— escolher música —' : '— nenhuma música marcada —'}</option>
          {marcadas.map(x => <option key={x.id} value={x.id} style={x.cancao_nova ? { fontWeight: 700, color: 'var(--ouro)' } : undefined}>{x.cancao_nova ? '★ ' : ''}{x.nome}{x.artista ? ' · ' + x.artista : ''}{x.outroRefrao ? ' (mesmo salmo, outro refrão)' : ''}</option>)}
          {foraDaLista && <option value={m.id}>{m.cancao_nova ? '★ ' : ''}{m.nome}{m.artista ? ' · ' + m.artista : ''} ({doDia ? 'não é do salmo de hoje' : doMomento.has(m.id) ? `não é do tempo ${tempo}` : `não marcada para ${it.momento}`})</option>}
        </select>
        <input key={'t' + it.id + it.musica_id} defaultValue={it.tom} placeholder={m?.tom_padrao || m?.tom_original || 'Tom'} aria-label="Tom"
          onBlur={e => e.target.value.trim() !== it.tom && onMudar({ tom: e.target.value.trim() })} />
      </div>
      <div className="row" style={{ justifyContent: 'flex-start', gap: 6, marginBottom: 4 }}>
        <span className="mut" style={{ fontSize: '.85rem' }}>Capotraste</span>
        <select value={it.capo ?? ''} onChange={e => onMudar({ capo: e.target.value === '' ? null : Number(e.target.value) })} style={{ margin: 0, padding: '4px 8px' }} aria-label="Capotraste nesta missa">
          <option value="">{m?.capo ? `Da música (${m.capo}ª casa)` : 'Da música (sem capo)'}</option>
          <option value={0}>Sem capotraste</option>
          {Array.from({ length: 9 }, (_, k) => k + 1).map(k => <option key={k} value={k}>{k}ª casa</option>)}
        </select>
      </div>
      <input key={'o' + it.id + it.obs} defaultValue={it.obs} placeholder={ehAclamacao(it.momento) ? 'Antífona (V.) do dia' : 'Observação (opcional)'} style={{ margin: '0 0 4px' }}
        onBlur={e => e.target.value.trim() !== it.obs && onMudar({ obs: e.target.value.trim() })} />
      {ehAclamacao(it.momento) && <BuscarAntifona data={data} onAchou={v => onMudar({ obs: v })} />}
      {ehSalmo && salmoDia && <div className="row" style={{ justifyContent: 'flex-start', gap: 8, marginBottom: 4 }}>
        <span className="mut" style={{ fontSize: '.85rem' }}>
          {todosSalmos ? 'Mostrando todos os salmos da Biblioteca.'
            : marcadas.length ? `Salmo de hoje (${salmoDia.referencia || 'CNBB'}): ${marcadas.length} ${marcadas.length === 1 ? 'melodia já cadastrada' : 'melodias já cadastradas'}.`
            : `Ainda não há melodia cadastrada para o salmo de hoje (${salmoDia.referencia || 'CNBB'}).`}
        </span>
        <button className="sec mini" onClick={() => setTodosSalmos(v => !v)}>{todosSalmos ? 'Só o salmo de hoje' : 'Ver todos os salmos'}</button>
      </div>}
      {ehSalmo && salmoDia && m?.cifra?.trim() && <div style={{ marginBottom: 6 }}><ConferirSalmo cifra={m.cifra} salmo={salmoDia} /></div>}
      {ehSalmo && !doYoutube && !ehConta() && <div className="row" style={{ justifyContent: 'flex-start', marginBottom: 4 }}>
        <button className="sec mini" onClick={() => setDoYoutube(true)}>▶ Trazer o salmo de um vídeo do YouTube</button></div>}
      {doYoutube && <div className="card" style={{ borderLeft: '4px solid var(--ouro)', margin: '6px 0' }}>
        <strong>▶ Salmo a partir de um vídeo do YouTube</strong>
        <p className="mut" style={{ fontSize: '.85rem', margin: '4px 0 0' }}>A música é salva na Biblioteca, marcada como {it.momento}, e já fica escolhida nesta missa.</p>
        <Editor youtube momentoId={momentoId} obsPadrao={obsDoSalmo(salmoDia)} salmo={salmoDia}
          existentes={Object.fromEntries(musicas.map(x => [chave(x.nome, x.artista), x]))}
          onSalvo={id => { setDoYoutube(false); if (id) onMudar({ musica_id: id, tom: '' }); }} onCancelar={() => setDoYoutube(false)} />
      </div>}
      {marcadas.length === 0 && !doDia && <div className="falta">Nenhuma música marcada para {it.momento}{tempo ? ` que sirva no tempo ${tempo}` : ''}. Marque na aba Biblioteca, nos botões de momento (e de tempo) de cada música.</div>}
      {m && !m.cifra.trim() && <div className="falta">Esta música ainda não tem cifra na Biblioteca.</div>}
      {m && m.cifra.trim() && !m.tom_original && tomEfetivo && <div className="falta">Sem tom original na Biblioteca: a cifra não será transposta.</div>}
      {it.tom && !lerTom(it.tom) && <div className="falta">Não entendi o tom “{it.tom}”.</div>}
    </div>
  );
}

function Detalhe({ id, musicos, musicas, porMomento, indicadas, momentos, preces, onFechar, onMudou }) {
  const [c, setC] = useState(null);
  const [itens, setItens] = useState([]);
  const [escala, setEscala] = useState([]);
  const [msg, setMsg] = useState('');
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState({});
  const [novoMom, setNovoMom] = useState('');
  const [salmoDia, setSalmoDia] = useState(null); // Salmo do dia (CNBB): filtra as melodias do item Salmo

  const carregar = async () => {
    const [a, b, e] = await Promise.all([
      supabase.from('missa_celebracoes').select('*').eq('id', id).single(),
      supabase.from('missa_itens').select('*').eq('celebracao_id', id).order('ordem'),
      supabase.from('missa_escalas').select('*').eq('celebracao_id', id)
    ]);
    setC(a.data); setItens(b.data || []); setEscala(e.data || []);
  };
  useEffect(() => { carregar(); }, [id]);

  async function mudarItem(it, campos) {
    setItens(x => x.map(i => i.id === it.id ? { ...i, ...campos } : i));
    const { error } = await supabase.from('missa_itens').update(campos).eq('id', it.id);
    if (error) { setMsg('Não foi possível salvar: ' + error.message); carregar(); }
    onMudou();
  }

  async function tirar(it) {
    if ((it.musica_id || it.oracao_id) && !confirm(`Tirar o momento "${it.momento}" desta missa?`)) return;
    await supabase.from('missa_itens').delete().eq('id', it.id); carregar(); onMudou();
  }
  async function inserir(nome, depoisDe) {
    let pos;
    if (depoisDe !== undefined) pos = depoisDe + 1;
    else {
      // coloca na posição natural, pela ordem da lista de momentos
      const ordemDe = Object.fromEntries(momentos.map(m => [m.nome.toLowerCase(), m.ordem]));
      const alvo = ordemDe[nome.toLowerCase()];
      pos = itens.length;
      if (alvo !== undefined) { const k = itens.findIndex(i => (ordemDe[i.momento.toLowerCase()] ?? -1) > alvo); if (k >= 0) pos = k; }
    }
    const { data, error } = await supabase.from('missa_itens').insert({ celebracao_id: id, momento: nome, ordem: 0 }).select().single();
    if (error) return setMsg('Não foi possível acrescentar: ' + error.message);
    const nova = [...itens]; nova.splice(pos, 0, data);
    await renumerar(nova); carregar(); onMudou();
  }
  function acrescentar() {
    let nome = novoMom;
    if (nome === '__outro') nome = (prompt('Nome do momento:') || '').trim();
    if (!nome) return;
    setNovoMom(''); inserir(nome);
  }
  async function escalar(m, sim) {
    if (sim) await supabase.from('missa_escalas').insert({ celebracao_id: id, musico_id: m.id });
    else await supabase.from('missa_escalas').delete().eq('celebracao_id', id).eq('musico_id', m.id);
    carregar(); onMudou();
  }
  async function salvarDados() {
    setMsg('');
    const quando = juntarDataHora(f.data, f.hora);
    if (!quando) return setMsg('Informe a data (dd/mm/aaaa) e a hora (hh:mm).');
    const { error } = await supabase.from('missa_celebracoes').update({ data_hora: quando.toISOString(), titulo: f.titulo.trim(), local: f.local.trim(), tempo: f.tempo, obs: f.obs.trim() }).eq('id', id);
    if (error) return setMsg('Não foi possível salvar: ' + error.message);
    setEditando(false); carregar(); onMudou();
  }
  async function excluir() {
    if (!confirm('Excluir esta missa e o roteiro dela? As músicas continuam na Biblioteca.')) return;
    await supabase.from('missa_celebracoes').delete().eq('id', id);
    onFechar(true);
  }

  if (!c) return <div className="card mut">Carregando…</div>;
  // número fixo de cada momento (opcionais ficam sem número)
  const numeroDe = Object.fromEntries(momentos.filter(m => m.numero).map(m => [m.nome.toLowerCase(), m.numero]));
  const escalados = musicos.filter(m => escala.some(e => e.musico_id === m.id));
  const semMusica = itens.filter(i => ehPrece(i.momento) ? !i.oracao_id : !i.musica_id).length;
  const textoZap = m => `Olá, ${m.nome.split(' ')[0]}! Missa ${dataLonga(c.data_hora)}${c.local ? ' · ' + c.local : ''}${c.titulo ? ' (' + c.titulo + ')' : ''}.\nAs músicas, letras e cifras estão no seu link:\n${linkPessoal(m.token)}`;

  return (
    <div className="card" style={{ borderLeft: '4px solid var(--ouro)' }}>
      <div className="row">
        <button className="sec mini" onClick={() => onFechar()}>◂ Voltar</button>
        <a className="botao" href={'/missa/' + id}>🎼 Modo celebração</a>
      </div>
      {!editando ? (
        <div style={{ marginTop: 12 }}>
          <div className="mut">{dataLonga(c.data_hora)}</div>
          <h1 style={{ marginTop: 2 }}>{c.titulo || 'Missa'}</h1>
          <div className="mut">{[c.local, c.tempo].filter(Boolean).join(' · ')}</div>
          {c.obs && <p style={{ margin: '6px 0 0' }}>{c.obs}</p>}
          <AvisosDoDia data={c.data_hora} musicas={musicas} />
          {(() => {
            const sq = sequenciaDoDia({ data: c.data_hora, titulo: c.titulo });
            if (!sq || itens.some(i => /^sequ/i.test(i.momento))) return null;
            return (
              <div className="aviso-coracao">
                <strong>📜 Sequência {sq.obrigatoria ? 'obrigatória' : 'facultativa'}</strong> · {sq.nome}. Cantada depois da segunda leitura e antes da Aclamação ao Evangelho.
                <div style={{ marginTop: 6 }}><button type="button" className="sec mini" onClick={() => inserir('Sequência')}>+ Acrescentar o momento Sequência</button></div>
              </div>
            );
          })()}
          <div className="row" style={{ justifyContent: 'flex-start', gap: 6, marginTop: 8 }}>
            <button className="sec mini" onClick={() => { setF({ ...c, data: fmtData(c.data_hora), hora: fmtHora(c.data_hora) }); setEditando(true); }}>Editar dados</button>
            <ConviteBotao missaId={id} dataHora={c.data_hora} titulo={c.titulo} />
            <EnviarMusicas celebracao={c} itens={itens} musicas={musicas} />
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <div className="grade2">
            <CampoDataHora data={f.data} hora={f.hora} onData={v => setF(x => ({ ...x, data: v }))} onHora={v => setF(x => ({ ...x, hora: v }))} />
            <div><label>Igreja / comunidade</label><input value={f.local} onChange={e => setF({ ...f, local: e.target.value })} /></div>
            <div><label>Celebração</label><input value={f.titulo} onChange={e => setF({ ...f, titulo: e.target.value })} /></div>
            <div><label>Tempo litúrgico</label><select value={f.tempo} onChange={e => setF({ ...f, tempo: e.target.value })} style={{ width: '100%' }}>{[...new Set([...TEMPOS, f.tempo].filter(Boolean))].map(t => <option key={t}>{t}</option>)}</select></div>
          </div>
          <label>Observações</label><input value={f.obs} onChange={e => setF({ ...f, obs: e.target.value })} />
          <div className="row" style={{ justifyContent: 'flex-start' }}><button onClick={salvarDados}>Salvar</button><button className="sec" onClick={() => setEditando(false)}>Cancelar</button></div>
        </div>
      )}

      <h2 style={{ marginTop: 20 }}>Leituras do dia</h2>
      <LeiturasDoDia data={c.data_hora} onCarregou={l => setSalmoDia(l?.salmo || null)} />

      <h2 style={{ marginTop: 20 }}>Músicas {semMusica > 0 && <span className="falta" style={{ fontFamily: 'inherit', fontSize: '.85rem' }}>· {semMusica} sem música</span>}</h2>
      {musicas.length === 0 && <p className="mut">A Biblioteca ainda está vazia: cadastre as músicas na aba Biblioteca para escolher aqui.</p>}
      <div>
        {itens.map((it, n) => (
          <Item key={it.id} it={it} n={n} total={itens.length} data={c.data_hora} tempo={c.tempo} numero={numeroDe[it.momento.toLowerCase()]} musicas={musicas} porMomento={porMomento} indicadas={indicadas}
            momentoId={momentos.find(m => m.nome.toLowerCase() === it.momento.toLowerCase())?.id} salmoDia={salmoDia} preces={preces}
            onMudar={campos => mudarItem(it, campos)} onTirar={() => tirar(it)} onDuplicar={() => inserir(it.momento, n)} />
        ))}
      </div>
      <div className="row" style={{ marginTop: 10, justifyContent: 'flex-start' }}>
        <select value={novoMom} onChange={e => setNovoMom(e.target.value)} style={{ margin: 0 }}>
          <option value="">Acrescentar momento…</option>
          {momentos.filter(m => m.ativo).map(m => <option key={m.id} value={m.nome}>{m.nome}</option>)}
          <option value="__outro">Outro (digitar)</option>
        </select>
        <button className="sec" onClick={acrescentar} disabled={!novoMom}>Acrescentar</button>
      </div>

      {!ehConta() && <>
      <h2 style={{ marginTop: 20 }}>Músicos</h2>
      {musicos.filter(m => m.ativo).length === 0 ? <p className="mut">Só você. Para tocar com outros músicos, cadastre-os na aba Músicos.</p> : (
        <div className="chips">
          {musicos.filter(m => m.ativo || escala.some(e => e.musico_id === m.id)).map(m => {
            const sim = escala.some(e => e.musico_id === m.id);
            return <button key={m.id} className={'chip' + (sim ? ' on' : '')} onClick={() => escalar(m, !sim)}>{sim ? '✓ ' : ''}{m.nome}{m.instrumento ? ' · ' + m.instrumento : ''}</button>;
          })}
        </div>
      )}
      {escalados.length > 0 && (
        <div className="chips" style={{ marginTop: 10 }}>
          {escalados.map(m => m.telefone
            ? <a key={m.id} className="chip" style={{ textDecoration: 'none' }} href={linkWhatsApp(m.telefone, textoZap(m))} target="_blank" rel="noreferrer">Avisar {m.nome.split(' ')[0]} pelo WhatsApp</a>
            : <span key={m.id} className="chip mut">{m.nome}: sem WhatsApp cadastrado</span>)}
        </div>
      )}
      </>}
      {msg && <p className="err">{msg}</p>}
      <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
        <button className="sec" style={{ color: 'var(--bad)', borderColor: 'var(--bad)' }} onClick={excluir}>Excluir missa</button>
      </div>
    </div>
  );
}

export default function Missas({ alvo }) {
  const [lista, setLista] = useState(null);
  const [resumo, setResumo] = useState({});
  const [musicos, setMusicos] = useState([]);
  const [musicas, setMusicas] = useState([]);
  const [momentos, setMomentos] = useState([]);
  const [preces, setPreces] = useState([]); // preces que podem ser escolhidas no momento Prece
  const [historico, setHistorico] = useState([]);
  const [ligacoes, setLigacoes] = useState([]);
  const [nova, setNova] = useState(false);
  const [aberta, setAberta] = useState(null);
  const [dataNova, setDataNova] = useState('');
  // vindo do Calendário: abrir uma missa ou criar uma no dia escolhido
  useEffect(() => {
    if (!alvo) return;
    if (alvo.missa) { setNova(false); setAberta(alvo.missa); }
    if (alvo.nova) { setAberta(null); setDataNova(alvo.nova); setNova(true); }
  }, [alvo]);
  const [verAnteriores, setVerAnteriores] = useState(false);

  const carregar = async () => {
    const [a, b, d, e, g, h, pr] = await Promise.all([
      supabase.from('missa_celebracoes').select('*').order('data_hora'),
      supabase.from('missa_itens').select('celebracao_id, momento, musica_id, oracao_id'),
      supabase.from('missa_musicos').select('*').order('nome'),
      supabase.from('missa_musicas').select('id, nome, artista, cifra, tom_original, tom_padrao, capo, tempos, obs, cancao_nova').order('nome'),
      supabase.from('missa_momentos').select('*').order('ordem'),
      supabase.from('missa_musicas_momentos').select('*'),
      supabase.from('missa_oracoes').select('id, nome').eq('ativo', true).eq('grupo', 'final').neq('texto', '').order('ordem')
    ]);
    setPreces(pr.data || []);
    setLigacoes(h.data || []);
    setLista(a.data || []);
    const r = {};
    (b.data || []).forEach(i => { const x = (r[i.celebracao_id] ||= { total: 0, faltam: 0 }); x.total++; if (ehPrece(i.momento) ? !i.oracao_id : !i.musica_id) x.faltam++; });
    setResumo(r); setHistorico(b.data || []);
    setMusicos(d.data || []); setMusicas(e.data || []); setMomentos(g.data || []);
  };
  useEffect(() => { carregar(); }, []);

  // Quantas vezes cada música já foi usada em cada momento (para sugerir primeiro)
  const porMomento = useMemo(() => {
    const p = {};
    historico.forEach(i => { if (!i.musica_id) return; const k = i.momento.toLowerCase(); (p[k] ||= {}); p[k][i.musica_id] = (p[k][i.musica_id] || 0) + 1; });
    return p;
  }, [historico]);

  // Músicas marcadas na Biblioteca para cada momento (pelo nome do momento)
  const indicadas = useMemo(() => {
    const nomeDe = Object.fromEntries(momentos.map(m => [m.id, m.nome.toLowerCase()]));
    const r = {};
    ligacoes.forEach(l => { const k = nomeDe[l.momento_id]; if (k) (r[k] ||= new Set()).add(l.musica_id); });
    return r;
  }, [ligacoes, momentos]);

  if (lista === null) return <p className="mut">Carregando…</p>;
  if (aberta) return <Detalhe id={aberta} musicos={musicos} musicas={musicas} porMomento={porMomento} indicadas={indicadas} momentos={momentos} preces={preces}
    onMudou={carregar} onFechar={() => { setAberta(null); carregar(); }} />;

  const limite = Date.now() - 12 * 3600e3;
  const proximas = lista.filter(c => new Date(c.data_hora).getTime() >= limite);
  const anteriores = lista.filter(c => new Date(c.data_hora).getTime() < limite).reverse();
  const cartao = c => {
    const r = resumo[c.id] || { total: 0, faltam: 0 };
    return (
      <div key={c.id} className="card" style={{ cursor: 'pointer' }} onClick={() => setAberta(c.id)}>
        <div className="row">
          <span>
            <strong>{dataLonga(c.data_hora)}</strong>
            <div className="mut">{[c.titulo, c.local].filter(Boolean).join(' · ') || 'Missa'}</div>
          </span>
          <span className={r.faltam ? 'falta' : 'okmsg'} style={{ fontSize: '.85rem' }}>{r.total === 0 ? 'Sem momentos' : r.faltam ? `${r.faltam} de ${r.total} sem música` : '✓ Roteiro completo'}</span>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Próximas missas</h2>
        {!nova && <button onClick={() => setNova(true)}>+ Nova missa</button>}
      </div>
      {nova && <NovaMissa key={dataNova} dataInicial={dataNova} musicas={musicas} anteriores={[...lista].reverse()} onCancelar={() => { setNova(false); setDataNova(''); }} onCriada={id => { setNova(false); carregar(); setAberta(id); }} />}
      {proximas.length === 0 && !nova && <div className="card mut">Nenhuma missa marcada. Toque em “+ Nova missa”.</div>}
      {proximas.map(cartao)}
      {anteriores.length > 0 && (
        <>
          <button className="sec" style={{ marginTop: 8 }} onClick={() => setVerAnteriores(!verAnteriores)}>{verAnteriores ? 'Esconder anteriores' : `Ver anteriores (${anteriores.length})`}</button>
          {verAnteriores && <div style={{ marginTop: 12 }}>{anteriores.map(cartao)}</div>}
        </>
      )}
    </>
  );
}
