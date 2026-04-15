import React, { useState, useEffect, useCallback } from 'react'
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { supabase } from '../lib/supabase'
import { getProdutos, getHistoricoLocal } from '../lib/db'

const DIAS_ALERTA = 30

function diasParaVencer(data: string | null) {
  if (!data) return null
  const hoje = new Date(); hoje.setHours(0,0,0,0)
  return Math.floor((new Date(data + 'T00:00:00').getTime() - hoje.getTime()) / 86400000)
}

interface Props { online: boolean; refresh: number; onNavegarPara: (aba: string) => void }

export default function DashboardScreen({ online, refresh, onNavegarPara }: Props) {
  const [stats, setStats] = useState({ total: 0, criticos: 0, zerados: 0, vencendo: 0, vencidos: 0, entradasHoje: 0, saidasHoje: 0 })
  const [alertas, setAlertas] = useState<any[]>([])
  const [ultimasMovs, setUltimasMovs] = useState<any[]>([])
  const [carregando, setCarregando] = useState(true)
  const [recarregando, setRecarregando] = useState(false)

  const carregar = useCallback(async () => {
    const produtos = await getProdutos()
    const hoje = new Date().toISOString().split('T')[0]

    const total    = produtos.length
    const criticos = produtos.filter(p => p.quantidade_atual > 0 && p.quantidade_atual <= p.quantidade_minima).length
    const zerados  = produtos.filter(p => p.quantidade_atual <= 0).length
    const vencendo = produtos.filter(p => { const d = diasParaVencer(p.data_validade); return d !== null && d >= 0 && d <= DIAS_ALERTA }).length
    const vencidos = produtos.filter(p => { const d = diasParaVencer(p.data_validade); return d !== null && d < 0 }).length

    const alertasList = produtos.filter(p =>
      p.quantidade_atual <= p.quantidade_minima ||
      (diasParaVencer(p.data_validade) !== null && diasParaVencer(p.data_validade)! <= DIAS_ALERTA)
    ).slice(0, 10)

    setAlertas(alertasList)
    setStats(s => ({ ...s, total, criticos, zerados, vencendo, vencidos }))

    // Movs do servidor se online
    if (online) {
      const { data: movsHoje } = await supabase
        .from('movimentacoes_estoque')
        .select('tipo')
        .gte('created_at', hoje)
      const entradasHoje = movsHoje?.filter(m => m.tipo === 'entrada').length ?? 0
      const saidasHoje   = movsHoje?.filter(m => m.tipo === 'saida').length ?? 0
      setStats(s => ({ ...s, entradasHoje, saidasHoje }))

      const { data: recentes } = await supabase
        .from('movimentacoes_estoque')
        .select('*, produtos_estoque(nome, unidade)')
        .order('created_at', { ascending: false })
        .limit(10)
      setUltimasMovs(recentes || [])
    } else {
      const locais = await getHistoricoLocal(10)
      setUltimasMovs(locais)
    }

    setCarregando(false)
    setRecarregando(false)
  }, [online])

  useEffect(() => { carregar() }, [refresh, carregar])

  function formatarHora(iso: string) {
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  }

  const STAT_CARDS = [
    { label: 'Total',     valor: stats.total,      cor: '#4f46e5', bg: '#eff6ff', icon: '📦' },
    { label: 'Críticos',  valor: stats.criticos,   cor: '#f59e0b', bg: '#fffbeb', icon: '⚠️' },
    { label: 'Zerados',   valor: stats.zerados,    cor: '#ef4444', bg: '#fef2f2', icon: '❌' },
    { label: 'Vencendo',  valor: stats.vencendo,   cor: '#f59e0b', bg: '#fffbeb', icon: '⏰' },
    { label: 'Vencidos',  valor: stats.vencidos,   cor: '#ef4444', bg: '#fef2f2', icon: '🗑' },
    { label: 'Entradas',  valor: stats.entradasHoje, cor: '#10b981', bg: '#f0fdf4', icon: '▲' },
    { label: 'Saídas',    valor: stats.saidasHoje,  cor: '#ef4444', bg: '#fef2f2', icon: '▼' },
  ]

  if (carregando) return (
    <View style={styles.centro}><ActivityIndicator size="large" color="#4f46e5" /></View>
  )

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={recarregando} onRefresh={() => { setRecarregando(true); carregar() }} colors={['#4f46e5']} />}
      >
        <View style={styles.cabecalho}>
          <Text style={styles.titulo}>🏠 Dashboard</Text>
          {!online && <View style={styles.offlineBadge}><Text style={styles.offlineTexto}>Offline</Text></View>}
        </View>

        {/* Cards de stats */}
        <View style={styles.statsGrid}>
          {STAT_CARDS.map(s => (
            <View key={s.label} style={[styles.statCard, { backgroundColor: s.bg }]}>
              <Text style={styles.statIcon}>{s.icon}</Text>
              <Text style={[styles.statNumero, { color: s.cor }]}>{s.valor}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Atalhos rápidos */}
        <View style={styles.card}>
          <Text style={styles.sectionTitulo}>Acesso rápido</Text>
          <View style={styles.atalhoRow}>
            {[
              { icon: '📷', label: 'Scanner', aba: 'scanner' },
              { icon: '➕', label: 'Cadastrar', aba: 'cadastro' },
              { icon: '📋', label: 'Produtos', aba: 'produtos' },
              { icon: '📊', label: 'Relatório', aba: 'relatorio' },
            ].map(a => (
              <TouchableOpacity key={a.aba} style={styles.atalhoBtn} onPress={() => onNavegarPara(a.aba)}>
                <Text style={styles.atalhoIcon}>{a.icon}</Text>
                <Text style={styles.atalhoLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Alertas */}
        {alertas.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitulo}>⚠️ Alertas ({alertas.length})</Text>
            {alertas.map(p => {
              const critico = p.quantidade_atual <= p.quantidade_minima
              const dias = diasParaVencer(p.data_validade)
              const vencProx = dias !== null && dias <= DIAS_ALERTA
              return (
                <View key={p.id} style={styles.alertaItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertaNome}>{p.nome}</Text>
                    <View style={styles.alertaBadges}>
                      {critico && (
                        <View style={[styles.miniBadge, { backgroundColor: '#fffbeb' }]}>
                          <Text style={[styles.miniBadgeTexto, { color: '#d97706' }]}>
                            {p.quantidade_atual <= 0 ? 'Zerado' : `Crítico: ${p.quantidade_atual} ${p.unidade}`}
                          </Text>
                        </View>
                      )}
                      {vencProx && dias !== null && (
                        <View style={[styles.miniBadge, { backgroundColor: dias < 0 ? '#fef2f2' : '#fffbeb' }]}>
                          <Text style={[styles.miniBadgeTexto, { color: dias < 0 ? '#dc2626' : '#d97706' }]}>
                            {dias < 0 ? 'Vencido' : `Vence em ${dias}d`}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              )
            })}
          </View>
        )}

        {/* Últimas movimentações */}
        <View style={styles.card}>
          <Text style={styles.sectionTitulo}>🔄 Últimas movimentações</Text>
          {ultimasMovs.length === 0 ? (
            <Text style={styles.vazio}>Nenhuma movimentação registrada</Text>
          ) : ultimasMovs.map((m, i) => {
            const cor = m.tipo === 'entrada' ? '#10b981' : m.tipo === 'saida' ? '#ef4444' : '#f59e0b'
            const nome = m.produtos_estoque?.nome || m.produto_nome || '—'
            const unidade = m.produtos_estoque?.unidade || m.unidade || ''
            return (
              <View key={m.id ?? i} style={styles.movItem}>
                <View style={[styles.movTipo, { backgroundColor: cor + '22' }]}>
                  <Text style={[styles.movTipoTexto, { color: cor }]}>
                    {m.tipo === 'entrada' ? '▲' : m.tipo === 'saida' ? '▼' : '⟳'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.movNome}>{nome}</Text>
                  <Text style={styles.movSub}>{formatarHora(m.created_at)} {m.destino ? `· ${m.destino}` : ''}</Text>
                </View>
                <Text style={[styles.movQtd, { color: cor }]}>
                  {m.tipo === 'saida' ? '-' : '+'}{m.quantidade} {unidade}
                </Text>
              </View>
            )
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  offlineBadge: { backgroundColor: '#fffbeb', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  offlineTexto: { fontSize: 11, color: '#d97706', fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCard: { width: '30%', flexGrow: 1, borderRadius: 12, padding: 12, alignItems: 'center', gap: 2 },
  statIcon: { fontSize: 18 },
  statNumero: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 10, color: '#64748b', fontWeight: '600', textAlign: 'center' },
  card: { backgroundColor: 'white', borderRadius: 14, padding: 14, gap: 10, borderWidth: 1, borderColor: '#f1f5f9' },
  sectionTitulo: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  atalhoRow: { flexDirection: 'row', gap: 8 },
  atalhoBtn: { flex: 1, alignItems: 'center', backgroundColor: '#f8fafc', borderRadius: 10, padding: 12, gap: 4, borderWidth: 1, borderColor: '#e2e8f0' },
  atalhoIcon: { fontSize: 22 },
  atalhoLabel: { fontSize: 11, color: '#475569', fontWeight: '600' },
  alertaItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  alertaNome: { fontSize: 13, fontWeight: '700', color: '#0f172a', marginBottom: 4 },
  alertaBadges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  miniBadge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  miniBadgeTexto: { fontSize: 11, fontWeight: '700' },
  movItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  movTipo: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  movTipoTexto: { fontSize: 14, fontWeight: '800' },
  movNome: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  movSub: { fontSize: 11, color: '#94a3b8' },
  movQtd: { fontSize: 14, fontWeight: '800' },
  vazio: { color: '#94a3b8', fontSize: 13, textAlign: 'center', padding: 8 },
})
