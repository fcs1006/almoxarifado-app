import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, StyleSheet, FlatList, TextInput,
  TouchableOpacity, RefreshControl, ActivityIndicator
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Produto } from '../types'
import { getProdutos } from '../lib/db'

function statusEstoque(p: Produto) {
  if (p.quantidade_atual <= 0) return { label: 'Zerado', cor: '#ef4444', bg: '#fef2f2' }
  if (p.quantidade_atual <= p.quantidade_minima) return { label: 'Crítico', cor: '#f59e0b', bg: '#fffbeb' }
  return { label: 'OK', cor: '#10b981', bg: '#f0fdf4' }
}

function diasParaVencer(dataValidade: string | null) {
  if (!dataValidade) return null
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const val = new Date(dataValidade + 'T00:00:00')
  return Math.floor((val.getTime() - hoje.getTime()) / 86400000)
}

interface Props { refresh: number }

export default function EstoqueScreen({ refresh }: Props) {
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [recarregando, setRecarregando] = useState(false)

  const carregar = useCallback(async (b = busca) => {
    const data = await getProdutos(b)
    setProdutos(data)
    setCarregando(false)
    setRecarregando(false)
  }, [busca])

  useEffect(() => { carregar() }, [refresh])

  useEffect(() => {
    const t = setTimeout(() => carregar(busca), 300)
    return () => clearTimeout(t)
  }, [busca])

  function ProdutoItem({ item }: { item: Produto }) {
    const st = statusEstoque(item)
    const dias = diasParaVencer(item.data_validade)
    const vencendo = dias !== null && dias <= 30
    const vencido = dias !== null && dias < 0

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.nomeProduto}>{item.nome}</Text>
            {item.codigo_barras && (
              <Text style={styles.codigo}>{item.codigo_barras}</Text>
            )}
          </View>
          <View style={[styles.badge, { backgroundColor: st.bg }]}>
            <Text style={[styles.badgeTexto, { color: st.cor }]}>{st.label}</Text>
          </View>
        </View>

        <View style={styles.cardBottom}>
          <View style={styles.qtdContainer}>
            <Text style={[styles.qtdNumero, { color: item.quantidade_atual <= 0 ? '#ef4444' : item.quantidade_atual <= item.quantidade_minima ? '#f59e0b' : '#0f172a' }]}>
              {item.quantidade_atual}
            </Text>
            <Text style={styles.unidade}> {item.unidade}</Text>
          </View>

          <View style={styles.infoExtra}>
            {item.localizacao ? (
              <Text style={styles.infoTexto}>📍 {item.localizacao}</Text>
            ) : null}
            {item.categorias_estoque ? (
              <View style={[styles.catBadge, { backgroundColor: (item.categorias_estoque.cor || '#6b7280') + '22' }]}>
                <Text style={[styles.catTexto, { color: item.categorias_estoque.cor || '#6b7280' }]}>
                  {item.categorias_estoque.nome}
                </Text>
              </View>
            ) : null}
            {vencido ? (
              <View style={[styles.catBadge, { backgroundColor: '#fef2f2' }]}>
                <Text style={[styles.catTexto, { color: '#ef4444' }]}>Vencido</Text>
              </View>
            ) : vencendo && dias !== null ? (
              <View style={[styles.catBadge, { backgroundColor: '#fffbeb' }]}>
                <Text style={[styles.catTexto, { color: '#f59e0b' }]}>Vence em {dias}d</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Barra de estoque */}
        <View style={styles.barraContainer}>
          <View style={[styles.barra, {
            width: `${Math.min(100, item.quantidade_minima > 0 ? (item.quantidade_atual / Math.max(item.quantidade_atual, item.quantidade_minima * 3)) * 100 : 100)}%` as any,
            backgroundColor: st.cor
          }]} />
        </View>
      </View>
    )
  }

  if (carregando) return (
    <View style={styles.centro}>
      <ActivityIndicator size="large" color="#4f46e5" />
    </View>
  )

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.titulo}>📋 Estoque</Text>

      <View style={styles.buscaContainer}>
        <TextInput
          style={styles.buscaInput}
          placeholder="🔍 Buscar produto ou código..."
          value={busca}
          onChangeText={setBusca}
          clearButtonMode="while-editing"
        />
      </View>

      <Text style={styles.total}>{produtos.length} produto{produtos.length !== 1 ? 's' : ''}</Text>

      <FlatList
        data={produtos}
        keyExtractor={p => p.id}
        renderItem={({ item }) => <ProdutoItem item={item} />}
        contentContainerStyle={{ padding: 12, paddingTop: 4, gap: 8 }}
        refreshControl={
          <RefreshControl
            refreshing={recarregando}
            onRefresh={() => { setRecarregando(true); carregar() }}
            colors={['#4f46e5']}
          />
        }
        ListEmptyComponent={
          <View style={styles.centro}>
            <Text style={{ fontSize: 40 }}>📦</Text>
            <Text style={styles.vazio}>
              {busca ? 'Nenhum produto encontrado' : 'Sem produtos no estoque local.\nFaça uma sincronização.'}
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  titulo: { fontSize: 20, fontWeight: '800', color: '#0f172a', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 },
  buscaContainer: { paddingHorizontal: 12, marginBottom: 4 },
  buscaInput: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 12, fontSize: 15, backgroundColor: 'white' },
  total: { paddingHorizontal: 16, paddingVertical: 4, fontSize: 12, color: '#94a3b8', fontWeight: '600' },
  card: { backgroundColor: 'white', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#f1f5f9', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4, elevation: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  nomeProduto: { fontSize: 14, fontWeight: '700', color: '#0f172a', lineHeight: 20 },
  codigo: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeTexto: { fontSize: 11, fontWeight: '700' },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  qtdContainer: { flexDirection: 'row', alignItems: 'baseline' },
  qtdNumero: { fontSize: 22, fontWeight: '800' },
  unidade: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  infoExtra: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' },
  infoTexto: { fontSize: 11, color: '#94a3b8' },
  catBadge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  catTexto: { fontSize: 11, fontWeight: '600' },
  barraContainer: { height: 3, backgroundColor: '#f1f5f9', borderRadius: 999, marginTop: 10, overflow: 'hidden' },
  barra: { height: 3, borderRadius: 999 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 8 },
  vazio: { color: '#94a3b8', textAlign: 'center', fontSize: 14, lineHeight: 22 },
})
