'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { simples } from '@/lib/util';
import { lerCasas, lerDedos, acordeOpenD } from '@/lib/acordes';
import DiagramaAcorde from '@/components/DiagramaAcorde';

// Banco de acordes de violão (afinação normal): o sistema desenha o quadro a partir das casas
export default function Acordes() {
  const [lista, setLista] = useState([]);
  const [busca, setBusca] = useState('');
  const [f, setF] = useState(null); // acorde em edição: { velho, nome, casas, dedos }
  const [msg, setMsg] = useState('');
  const [formato, setFormato] = useState('padrao'); // padrao | opend: qual forma do acorde está sendo vista/editada
  const od = formato === 'opend';

  const carregar = async () => { const { data } = await supabase.from('missa_acordes').select('*').order('ordem').order('nome'); setLista(data || []); };
  useEffect(() => { carregar(); }, []);

  const t = simples(busca);
  const vistos = lista.filter(a => !t || simples(a.nome).includes(t));

  async function salvar() {
    if (od) return salvarOpenD();
    const nome = f.nome.trim();
    if (!nome) return setMsg('Digite o nome do acorde (ex.: Am7).');
    if (!lerCasas(f.casas)) return setMsg('Casas inválidas. Use 6 valores, da corda 6 à corda 1, como: X 0 2 2 1 0');
    if (f.dedos.trim() && !lerDedos(f.dedos)) return setMsg('Dedos inválidos. Use 6 números de 0 a 4, como: 0 0 2 3 1 0');
    if (!f.velho && lista.some(a => a.nome === nome)) return setMsg('Já existe um acorde com esse nome.');
    const reg = { nome, casas: f.casas.trim().toUpperCase(), dedos: f.dedos.trim() || null };
    if (!f.velho) reg.ordem = Math.max(0, ...lista.map(a => a.ordem)) + 10;
    const { error } = f.velho ? await supabase.from('missa_acordes').update(reg).eq('nome', f.velho) : await supabase.from('missa_acordes').insert(reg);
    if (error) return setMsg('Não foi possível salvar: ' + error.message);
    setF(null); setMsg('✓ Salvo'); carregar();
  }
  async function salvarOpenD() {
    const vazio = !f.casas.trim();
    if (!vazio && !lerCasas(f.casas)) return setMsg('Casas inválidas. Use 6 valores, da corda 6 à corda 1, como: 0 0 0 0 0 0');
    if (f.dedos.trim() && !lerDedos(f.dedos)) return setMsg('Dedos inválidos. Use 6 números de 0 a 4, como: 1 1 1 1 1 1');
    const reg = vazio ? { casas_open_d: null, dedos_open_d: null } : { casas_open_d: f.casas.trim().toUpperCase(), dedos_open_d: f.dedos.trim() || null };
    const { error } = await supabase.from('missa_acordes').update(reg).eq('nome', f.velho);
    if (error) return setMsg('Não foi possível salvar: ' + error.message);
    setF(null); setMsg(vazio ? '✓ Voltou para a forma calculada pelo sistema' : '✓ Salvo'); carregar();
  }
  async function excluir() {
    if (!confirm('Excluir o acorde ' + f.velho + '?')) return;
    const { error } = await supabase.from('missa_acordes').delete().eq('nome', f.velho);
    if (error) return setMsg('Não foi possível excluir: ' + error.message);
    setF(null); setMsg('Acorde excluído'); carregar();
  }

  return (
    <>
      <h2>Acordes</h2>
      <div className="card mut" style={{ fontSize: '.92rem' }}>
        Cada acorde é escrito pelas casas, da <strong>corda 6 (grave)</strong> à <strong>corda 1 (aguda)</strong>: <code>X</code> = corda abafada, <code>0</code> = solta, número = casa.
        Exemplo: Am = <code>X 0 2 2 1 0</code>. O sistema desenha o quadro e calcula a pestana e os dedos sozinho; só preencha “Dedos” se quiser outra digitação.
      </div>
      <div className="row" style={{ gap: 6, margin: '10px 0 0', justifyContent: 'flex-start' }}>
        <button type="button" className={'cer-mini' + (od ? ' sec' : '')} onClick={() => { setFormato('padrao'); setF(null); setMsg(''); }}>Padrão</button>
        <button type="button" className={'cer-mini' + (od ? '' : ' sec')} onClick={() => { setFormato('opend'); setF(null); setMsg(''); }}>Open D</button>
        {od && <span className="mut" style={{ fontSize: '.9rem' }}>D A D F♯ A D · o sistema calcula; ✎ = forma gravada por você</span>}
      </div>
      <div className="row" style={{ gap: 8, margin: '10px 0' }}>
        <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar acorde" style={{ flex: 1 }} />
        {!od && <button type="button" onClick={() => { setF({ velho: null, nome: '', casas: '', dedos: '' }); setMsg(''); }}>+ Novo acorde</button>}
      </div>
      {msg && <p className="mut">{msg}</p>}

      {f && (
        <div className="card">
          <strong>{f.velho ? 'Editar ' + f.velho : 'Novo acorde'}{od ? ' · Open D' : ''}</strong>
          {od && <p className="mut" style={{ margin: '4px 0 0', fontSize: '.9rem' }}>Deixe as casas em branco para o sistema calcular a forma.</p>}
          <div className="grid2" style={{ marginTop: 8 }}>
            <div><label>Nome</label><input value={f.nome} disabled={od} onChange={e => setF({ ...f, nome: e.target.value })} placeholder="Am7, G/B, D4…" /></div>
            <div><label>Casas (corda 6 → 1)</label><input value={f.casas} onChange={e => setF({ ...f, casas: e.target.value })} placeholder={od ? 'em branco = calculado' : 'X 0 2 2 1 0'} autoCapitalize="characters" /></div>
          </div>
          <label>Dedos (opcional, 0 = sem dedo)</label>
          <input value={f.dedos} onChange={e => setF({ ...f, dedos: e.target.value })} placeholder="0 0 2 3 1 0" />
          <div style={{ textAlign: 'center', margin: '10px 0' }}>
            {lerCasas(f.casas) ? <DiagramaAcorde casas={f.casas} dedos={f.dedos} largura={110} />
              : od ? (() => { const g = acordeOpenD(f.nome); return g ? <><DiagramaAcorde casas={g.casas} dedos={g.dedos} largura={110} /><div className="mut" style={{ fontSize: '.85rem' }}>calculado pelo sistema: {g.casas}</div></> : <span className="mut">O sistema não sabe calcular este acorde na Open D</span>; })()
              : <span className="mut">Digite as casas para ver o quadro</span>}
          </div>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <button type="button" onClick={salvar}>Salvar</button>
            <button type="button" className="sec" onClick={() => { setF(null); setMsg(''); }}>Cancelar</button>
            {f.velho && !od && <button type="button" className="sec" onClick={excluir} style={{ marginLeft: 'auto' }}>Excluir</button>}
          </div>
        </div>
      )}

      <div className="acordes-grade">
        {vistos.map(a => (
          <button key={a.nome} type="button" className="acorde-item" onClick={() => { setF(od ? { velho: a.nome, nome: a.nome, casas: a.casas_open_d || '', dedos: a.dedos_open_d || '' } : { velho: a.nome, nome: a.nome, casas: a.casas, dedos: a.dedos || '' }); setMsg(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span className="acorde-nome">{a.nome}{od && a.casas_open_d ? ' ✎' : ''}</span>
            {od ? (() => { const g = a.casas_open_d ? { casas: a.casas_open_d, dedos: a.dedos_open_d } : acordeOpenD(a.nome); return g ? <DiagramaAcorde casas={g.casas} dedos={g.dedos} /> : <span className="mut" style={{ fontSize: '.8rem', padding: '34px 0' }}>sem quadro</span>; })() : <DiagramaAcorde casas={a.casas} dedos={a.dedos} />}
          </button>
        ))}
        {!vistos.length && <p className="mut">Nenhum acorde encontrado.</p>}
      </div>
    </>
  );
}
