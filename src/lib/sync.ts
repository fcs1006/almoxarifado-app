import { supabase } from './supabase'
import {
  upsertProdutos, upsertCategorias,
  getPendentes, marcarEnviado, marcarErro,
  getConfig, setConfig
} from './db'

let sincronizando = false

export async function sincronizarTudo(): Promise<{ ok: boolean; pendentesEnviados: number; erro?: string }> {
  if (sincronizando) return { ok: true, pendentesEnviados: 0 }
  sincronizando = true

  try {
    // 1. Puxa categorias
    const { data: cats } = await supabase.from('categorias_estoque').select('*')
    if (cats?.length) await upsertCategorias(cats)

    // 2. Puxa produtos (tudo, ou só os atualizados desde o último sync)
    const ultimoSync = await getConfig('ultimo_sync_produtos')
    let query = supabase.from('produtos_estoque').select('*').eq('ativo', true)
    if (ultimoSync) query = query.gte('updated_at', ultimoSync)

    const { data: prods } = await query
    if (prods?.length) await upsertProdutos(prods)
    await setConfig('ultimo_sync_produtos', new Date().toISOString())

    // 3. Envia movimentações pendentes
    const pendentes = await getPendentes()
    let enviados = 0

    for (const p of pendentes) {
      const { data, error } = await supabase.rpc('registrar_movimentacao_estoque', {
        p_produto_id: p.produto_id,
        p_tipo: p.tipo,
        p_quantidade: p.quantidade,
        p_motivo: p.motivo || '',
        p_usuario: p.usuario_nome || '',
        p_destino: p.destino || '',
        p_observacao: p.observacao || '',
      })

      if (error || !data?.ok) {
        await marcarErro(p.id, error?.message || data?.error || 'Erro desconhecido')
      } else {
        await marcarEnviado(p.id)
        enviados++
      }
    }

    await setConfig('ultimo_sync', new Date().toISOString())
    return { ok: true, pendentesEnviados: enviados }
  } catch (e: any) {
    return { ok: false, pendentesEnviados: 0, erro: e.message }
  } finally {
    sincronizando = false
  }
}

export async function sincronizarPendentes(): Promise<number> {
  const pendentes = await getPendentes()
  let enviados = 0

  for (const p of pendentes) {
    try {
      const { data, error } = await supabase.rpc('registrar_movimentacao_estoque', {
        p_produto_id: p.produto_id,
        p_tipo: p.tipo,
        p_quantidade: p.quantidade,
        p_motivo: p.motivo || '',
        p_usuario: p.usuario_nome || '',
        p_destino: p.destino || '',
        p_observacao: p.observacao || '',
      })

      if (!error && data?.ok) {
        await marcarEnviado(p.id)
        enviados++
      }
    } catch (_) {}
  }

  return enviados
}
