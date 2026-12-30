'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { chaveAcorde } from '@/lib/acordes';

// Banco de acordes (Configurações → Acordes): busca online e guarda no aparelho para funcionar sem internet
export function useAcordes() {
  const [banco, setBanco] = useState([]);
  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem('missa:acordes') || 'null'); if (Array.isArray(c)) setBanco(c); } catch {}
    (async () => {
      try {
        const { data, error } = await supabase.from('missa_acordes').select('nome,casas,dedos,casas_open_d,dedos_open_d');
        if (error || !Array.isArray(data) || !data.length) return;
        setBanco(data); try { localStorage.setItem('missa:acordes', JSON.stringify(data)); } catch {}
      } catch {}
    })();
  }, []);
  return banco;
}
export const mapaAcordes = banco => { const m = {}; (banco || []).forEach(a => { const k = chaveAcorde(a.nome); if (k && !m[k]) m[k] = a; }); return m; };
