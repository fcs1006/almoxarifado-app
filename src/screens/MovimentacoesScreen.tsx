import React, { useState, useEffect } from 'react'
import { View, Text, StyleSheet, FlatList, RefreshControl, TouchableOpacity } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getHistoricoLocal } from '../lib/db'

function formatarData(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

interface Props { refresh: number }

export default function MovimentacoesScreen({ refresh }: Props) {
  const [movs, setMovs] = useState<any[]>([])
  const [recarregando, setRecarregando] = useState(false)

  async function carregar() {
    const data = await getHistoricoLocal(100)
    setMovs(data)
    setRecarregando(false)
  }

  useEffect(() => { carregar() }, [refresh])

  const cfg = {
    entrada: { bg: '#f0fdf4', cor: '#10b981', label: '▲ Entrada', borda: '#bbf7d0' },
    saida:   { bg: '#fef2f2', cor: '#ef4444', label: '▼ Saída',   borda: '#fecaca' },
    ajuste:  { bg: '#fffbeb', cor: '#f59e0b', label: '⟳ Ajuste',  borda: '#fde68a' },
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.titulo}>🔄 Movimentações</Text>
      <Text style={styles.sub}>Histórico local (últimas 100)</Text>

      <FlatList
        data={movs}
        keyExtractor={m => String(m.id)}
        refreshControl={
          <RefreshControl refreshing={recarregando} onRefresh={() => { setRecarregando(true); carregar() }} colors={['#4f46e5']} />
        }
        contentContainerStyle={{ padding: 12, gap: 8 }}
        renderItem={({ item }) => {
          const c = cfg[item.tipo as keyof typeof cfg] || cfg.ajuste
          return (
            <View style={[styles.card, { borderLeftColor: c.borda, backgroundColor: c.bg }]}>
              <View style={styles.topo}>
                <View style={[styles.tipoBadge, { backgroundColor: c.cor + '22' }]}>
                  <Text style={[styles.tipoTexto, { color: c.cor }]}>{c.label}</Text>
                </View>
                <View style={styles.topoDireita}>
                  {item.enviado === 0 && (
                    <View style={styles.pendenteBadge}>
                      <Text style={styles.pendenteTexto}>⏳ Pendente</Text>
                    </View>
                  )}
                  <Text style={styles.data}>{formatarData(item.created_at)}</Text>
                </View>
              </View>

              <Text style={styles.nomeProduto}>{item.produto_nome || item.produto_id}</Text>

              <View style={styles.rodape}>
                <Text style={[styles.qtd, { color: c.cor }]}>
                  {item.tipo === 'saida' ? '-' : '+'}{item.quantidade} {item.unidade || ''}
                </Text>
                {item.destino ? <Text style={styles.detalhe}>→ {item.destino}</Text> : null}
                {item.motivo ? <Text style={styles.detalhe}>{item.motivo}</Text> : null}
              </View>

              {item.erro ? (
                <Text style={styles.erro}>⚠️ {item.erro}</Text>
              ) : null}
            </View>
          )
        }}
        ListEmptyComponent={
          <View style={styles.vazio}>
            <Text style={{ fontSize: 40 }}>📋</Text>
            <Text style={styles.vazioTexto}>Nenhuma movimentação registrada ainda.</Text>
          </View>
        }
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  titulo: { fontSize: 20, fontWeight: '800', color: '#0f172a', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  sub: { fontSize: 12, color: '#94a3b8', paddingHorizontal: 20, marginBottom: 8 },
  card: { borderRadius: 12, padding: 14, borderLeftWidth: 4, borderWidth: 1, borderColor: '#f1f5f9' },
  topo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  tipoBadge: { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3 },
  tipoTexto: { fontSize: 12, fontWeight: '700' },
  topoDireita: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pendenteBadge: { backgroundColor: '#fef3c7', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  pendenteTexto: { fontSize: 10, color: '#d97706', fontWeight: '700' },
  data: { fontSize: 11, color: '#94a3b8' },
  nomeProduto: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 6 },
  rodape: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' },
  qtd: { fontSize: 16, fontWeight: '800' },
  detalhe: { fontSize: 12, color: '#64748b', backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  erro: { fontSize: 11, color: '#ef4444', marginTop: 6 },
  vazio: { alignItems: 'center', padding: 40, gap: 8 },
  vazioTexto: { color: '#94a3b8', fontSize: 14, textAlign: 'center' },
})
