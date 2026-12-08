'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { lerConta } from '@/lib/conta';

// Partituras: vários arquivos (PDF ou foto) por música, cada um com o tom.
// Cadastro na Biblioteca (administrador); leitura no Modo celebração.

const BUCKET = 'partituras';
const CACHE = 'missa-celebracao-v1';
const norm = t => String(t || '').trim().toLowerCase();
const extensao = f => (f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg');

export function GerenciarPartituras({ musicaId, onMudou }) {
  const [lista, setLista] = useState([]);
  const [f, setF] = useState({ tom: '', obs: '' });
  const [arq, setArq] = useState(null);
  const [msg, setMsg] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [editando, setEditando] = useState(null); // { id, tom, obs }
  const input = useRef(null);

  const carregar = async () => {
    const { data } = await supabase.from('missa_partituras').select('*').eq('musica_id', musicaId).order('criado_em');
    setLista(data || []);
  };
  useEffect(() => { carregar(); }, [musicaId]);

  async function enviar() {
    setMsg('');
    if (!arq) return setMsg('Escolha o arquivo da partitura (PDF ou foto).');
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(arq.type)) return setMsg('Use PDF, JPG, PNG ou WEBP.');
    if (arq.size > 15 * 1024 * 1024) return setMsg('Arquivo muito grande (máximo 15 MB).');
    setEnviando(true);
    const caminho = `missa/${crypto.randomUUID()}.${extensao(arq)}`;
    const up = await supabase.storage.from(BUCKET).upload(caminho, arq, { contentType: arq.type });
    if (up.error) { setEnviando(false); return setMsg('Não foi possível enviar: ' + up.error.message); }
    const { error } = await supabase.from('missa_partituras').insert({
      musica_id: musicaId, tom: f.tom.trim(), obs: f.obs.trim(),
      caminho, tipo: arq.type === 'application/pdf' ? 'pdf' : 'imagem'
    });
    if (error) { await supabase.storage.from(BUCKET).remove([caminho]); setEnviando(false); return setMsg('Não foi possível salvar: ' + error.message); }
    setF({ tom: '', obs: '' }); setArq(null); if (input.current) input.current.value = '';
    setEnviando(false); setMsg('Partitura enviada.'); carregar(); onMudou?.();
  }

  async function ver(p) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(p.caminho, 600);
    if (error) return setMsg('Não foi possível abrir: ' + error.message);
    window.open(data.signedUrl, '_blank');
  }

  // Editar o tom e a observação de uma partitura já enviada
  async function salvarEdicao() {
    const { error } = await supabase.from('missa_partituras').update({ tom: editando.tom.trim(), obs: editando.obs.trim() }).eq('id', editando.id).select('id').single();
    if (error) return setMsg('Não foi possível salvar: ' + error.message);
    setEditando(null); setMsg('Partitura atualizada.'); carregar(); onMudou?.();
  }

  async function apagar(p) {
    if (!confirm(`Apagar a partitura${p.tom ? ' em ' + p.tom : ''}${p.obs ? ' (' + p.obs + ')' : ''}?`)) return;
    const { error } = await supabase.from('missa_partituras').delete().eq('id', p.id);
    if (error) return setMsg('Não foi possível apagar: ' + error.message);
    await supabase.storage.from(BUCKET).remove([p.caminho]);
    carregar(); onMudou?.();
  }

  return (
    <div style={{ marginTop: 8 }}>
      {lista.length === 0 && <p className="mut" style={{ fontSize: '.9rem', margin: '4px 0' }}>Nenhuma partitura enviada para esta música.</p>}
      {lista.map(p => editando?.id === p.id ? (
        <div key={p.id} className="row" style={{ justifyContent: 'flex-start', gap: 6, marginBottom: 6 }}>
          <span>🎼 {p.tipo === 'pdf' ? 'PDF' : 'Foto'}</span>
          <input placeholder="Tom (ex.: D)" value={editando.tom} onChange={e => setEditando({ ...editando, tom: e.target.value })} style={{ width: 110, margin: 0 }} autoFocus aria-label="Tom da partitura" />
          <input placeholder="Observação (opcional)" value={editando.obs} onChange={e => setEditando({ ...editando, obs: e.target.value })} style={{ width: 200, margin: 0 }} aria-label="Observação da partitura" />
          <button type="button" style={{ padding: '4px 12px' }} onClick={salvarEdicao}>Salvar</button>
          <button type="button" className="sec" style={{ padding: '4px 10px' }} onClick={() => setEditando(null)}>Cancelar</button>
        </div>
      ) : (
        <div key={p.id} className="row" style={{ marginBottom: 6 }}>
          <span>🎼 {p.tipo === 'pdf' ? 'PDF' : 'Foto'}{p.tom ? <> · Tom <strong>{p.tom}</strong></> : <span className="mut"> · sem tom informado</span>}{p.obs ? <span className="mut"> · {p.obs}</span> : null}</span>
          <span className="row" style={{ gap: 6 }}>
            <button type="button" className="sec" style={{ padding: '4px 10px' }} onClick={() => ver(p)}>Ver</button>
            <button type="button" className="sec" style={{ padding: '4px 10px' }} onClick={() => { setMsg(''); setEditando({ id: p.id, tom: p.tom || '', obs: p.obs || '' }); }}>{p.tom ? 'Editar' : '✏️ Informar tom'}</button>
            <button type="button" className="sec" style={{ padding: '4px 10px' }} onClick={() => apagar(p)}>Apagar</button>
          </span>
        </div>
      ))}
      <div className="row" style={{ justifyContent: 'flex-start', marginTop: 6, gap: 6 }}>
        <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setArq(e.target.files?.[0] || null)} style={{ width: 'auto', margin: 0, padding: 6 }} />
        <input placeholder="Tom (ex.: D)" value={f.tom} onChange={e => setF({ ...f, tom: e.target.value })} style={{ width: 110, margin: 0 }} />
        <input placeholder="Observação (opcional)" value={f.obs} onChange={e => setF({ ...f, obs: e.target.value })} style={{ width: 200, margin: 0 }} />
        <button type="button" onClick={enviar} disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar partitura'}</button>
      </div>
      {msg && <p className={msg.startsWith('Partitura enviada') || msg.startsWith('Partitura atualizada') ? 'okmsg' : 'err'} style={{ fontSize: '.9rem' }}>{msg}</p>}
    </div>
  );
}

// Arquivo da partitura: do aparelho (se já foi guardado) ou baixado agora e guardado para uso sem internet
export async function arquivoDaPartitura(p) {
  const chave = '/partitura/' + p.id;
  try {
    if ('caches' in window) {
      const c = await caches.open(CACHE);
      const r = await c.match(chave);
      if (r) return await r.blob();
    }
  } catch {}
  // o servidor do site confere o acesso à missa (login, link do músico ou convite) e entrega o arquivo
  const a = p.acesso || {};
  const headers = {};
  let jwt = null;
  try { jwt = (await supabase.auth.getSession()).data.session?.access_token || lerConta()?.jwt || null; } catch {}
  if (jwt) headers.Authorization = 'Bearer ' + jwt;
  const r = await fetch(`/api/partitura?${a.evento ? 'e=' + a.evento : 'm=' + a.missa}&p=${p.id}${a.token ? '&t=' + a.token : ''}${a.convite ? '&c=' + a.convite : ''}`, { headers });
  if (!r.ok) throw new Error('Sem acesso a esta partitura');
  const data = await r.blob();
  try {
    if ('caches' in window) {
      const c = await caches.open(CACHE);
      await c.put(chave, new Response(data, { headers: { 'Content-Type': data.type || (p.tipo === 'pdf' ? 'application/pdf' : 'image/jpeg') } }));
    }
  } catch {}
  return data;
}

// Mostra a partitura na própria página (PDF desenhado página por página; foto direto).
// Acompanha o tamanho da tela: ao girar o celular/tablet ou mudar o tamanho, redesenha na nova largura.
// Dois ajustes: "Largura" (ocupa a largura da tela) e "Página inteira" (a página cabe na altura da tela).
const AJUSTE = 'cerimonia:partitura-ajuste';
const lerAjuste = () => { try { return localStorage.getItem(AJUSTE) || 'largura'; } catch { return 'largura'; } };

export function VerPartitura({ p }) {
  const fora = useRef(null);   // área disponível (largura da tela)
  const caixa = useRef(null);  // onde ficam as páginas do PDF
  const [estado, setEstado] = useState('carregando');
  const [url, setUrl] = useState('');
  const [ajuste, setAjuste] = useState('largura');
  const [proporcao, setProporcao] = useState(0.707); // largura/altura da página (A4 em pé)
  const [larguraTela, setLarguraTela] = useState(0);
  const doc = useRef(null);
  useEffect(() => { setAjuste(lerAjuste()); }, []);
  const trocarAjuste = v => {
    setAjuste(v); try { localStorage.setItem(AJUSTE, v); } catch {}
    // leva o começo da partitura para o topo da tela, para a página inteira ficar visível
    setTimeout(() => fora.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
  };

  // largura disponível, sempre atualizada (girar a tela, abrir/fechar teclado, janela do navegador)
  useEffect(() => {
    const el = fora.current; if (!el) return;
    let t = 0;
    const medir = () => { clearTimeout(t); t = setTimeout(() => setLarguraTela(el.clientWidth), 150); };
    setLarguraTela(el.clientWidth);
    const ro = new ResizeObserver(medir); ro.observe(el);
    window.addEventListener('resize', medir);
    return () => { clearTimeout(t); ro.disconnect(); window.removeEventListener('resize', medir); };
  }, []);

  // largura final da página na tela
  const alturaUtil = typeof window !== 'undefined' ? Math.max(300, window.innerHeight - 140) : 800;
  const base = Math.max(240, larguraTela || 0);
  // a partitura nunca passa da largura da tela (o tamanho do texto A+/A− não muda a partitura)
  const cabeInteira = alturaUtil * proporcao >= base; // na largura da tela a página já cabe inteira na altura
  const alvoLargura = Math.round(ajuste === 'pagina' && !cabeInteira ? alturaUtil * proporcao : base);

  // carrega o arquivo uma vez
  useEffect(() => {
    let vivo = true; let objUrl = '';
    (async () => {
      try {
        setEstado('carregando'); doc.current = null;
        const blob = await arquivoDaPartitura(p);
        if (!vivo) return;
        if (p.tipo !== 'pdf') {
          objUrl = URL.createObjectURL(blob);
          const img = new Image(); img.onload = () => { if (vivo && img.naturalHeight) setProporcao(img.naturalWidth / img.naturalHeight); }; img.src = objUrl;
          setUrl(objUrl); setEstado('ok'); return;
        }
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const d = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (!vivo) return;
        const v1 = (await d.getPage(1)).getViewport({ scale: 1 });
        setProporcao(v1.width / v1.height);
        doc.current = d; setEstado('desenhar');
      } catch (e) {
        if (vivo) setEstado(navigator.onLine ? 'erro' : 'offline');
      }
    })();
    return () => { vivo = false; if (objUrl) URL.revokeObjectURL(objUrl); };
  }, [p.id]);

  // desenha (de novo) as páginas do PDF sempre que a largura muda
  useEffect(() => {
    if (p.tipo !== 'pdf' || !doc.current || !larguraTela || !['desenhar', 'ok'].includes(estado)) return;
    let vivo = true; let tarefas = [];
    (async () => {
      const d = doc.current; const alvo = caixa.current; if (!alvo) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const pixels = Math.min(alvoLargura * dpr, 2600); // limite para não pesar na memória
      const novas = [];
      for (let n = 1; n <= d.numPages; n++) {
        const pg = await d.getPage(n); if (!vivo) return;
        const vp = pg.getViewport({ scale: pixels / pg.getViewport({ scale: 1 }).width });
        const cv = document.createElement('canvas');
        cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        Object.assign(cv.style, { width: alvoLargura + 'px', height: 'auto', maxWidth: '100%', display: 'block', margin: '0 auto 8px', background: '#fff' });
        const tarefa = pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }); tarefas.push(tarefa);
        await tarefa.promise; if (!vivo) return;
        novas.push(cv);
      }
      alvo.replaceChildren(...novas); // troca só quando todas as páginas estão prontas (sem piscar)
      setEstado('ok');
    })().catch(() => { if (vivo) setEstado('erro'); });
    return () => { vivo = false; tarefas.forEach(t => { try { t.cancel(); } catch {} }); };
  }, [p.id, estado === 'desenhar' || estado === 'ok' ? 'pronto' : estado, alvoLargura, larguraTela]);

  return (
    <div ref={fora} style={{ maxWidth: '100%', overflow: 'hidden', scrollMarginTop: 8 }}>
      {/* só aparece quando faz diferença: se na largura da tela a página já cabe inteira, não há o que ajustar */}
      {!cabeInteira && (
        <div className="chips" style={{ justifyContent: 'flex-end', margin: '0 0 8px' }}>
          <span className="mut" style={{ fontSize: '.85rem', alignSelf: 'center' }}>Ajustar:</span>
          <button type="button" aria-pressed={ajuste === 'largura'} className={'chip' + (ajuste === 'largura' ? ' on' : '')} onClick={() => trocarAjuste('largura')}>↔ Largura da tela</button>
          <button type="button" aria-pressed={ajuste === 'pagina'} className={'chip' + (ajuste === 'pagina' ? ' on' : '')} onClick={() => trocarAjuste('pagina')}>↕ Página inteira na tela</button>
        </div>
      )}
      {(estado === 'carregando' || estado === 'desenhar') && <p className="mut">Abrindo a partitura…</p>}
      {estado === 'erro' && <p className="err">Não foi possível abrir a partitura.</p>}
      {estado === 'offline' && <p className="err">Sem internet e esta partitura ainda não foi guardada no aparelho.</p>}
      {p.tipo === 'pdf'
        ? <div ref={caixa} />
        : url && <img src={url} alt="Partitura" style={{ width: alvoLargura + 'px', maxWidth: '100%', height: 'auto', display: 'block', margin: '0 auto', background: '#fff' }} />}
    </div>
  );
}
