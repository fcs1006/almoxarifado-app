import React, { useState, useEffect, useCallback } from 'react'
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../lib/supabase'
import { getProdutos, getHistoricoLocal } from '../lib/db'
import { colors, radii, shadows, font } from '../theme'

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

  const STAT_CARDS: { label: string; valor: number; cor: string; bg: string; icon: any }[] = [
    { label: 'Total',    valor: stats.total,       cor: colors.primary, bg: colors.primaryLight, icon: 'cube'            },
    { label: 'Críticos', valor: stats.criticos,    cor: colors.warning, bg: colors.warningLight, icon: 'warning'         },
    { label: 'Zerados',  valor: stats.zerados,     cor: colors.danger,  bg: colors.dangerLight,  icon: 'close-circle'    },
    { label: 'Vencendo', valor: stats.vencendo,    cor: colors.warning, bg: colors.warningLight, icon: 'time'            },
    { label: 'Vencidos', valor: stats.vencidos,    cor: colors.danger,  bg: colors.dangerLight,  icon: 'calendar'        },
    { label: 'Entradas', valor: stats.entradasHoje, cor: colors.success, bg: colors.successLight, icon: 'arrow-up-circle' },
    { label: 'Saídas',   valor: stats.saidasHoje,  cor: colors.danger,  bg: colors.dangerLight,  icon: 'arrow-down-circle'},
  ]

  const ATALHOS: { icon: any; label: string; aba: string; cor: string; bg: string }[] = [
    { icon: 'scan',       label: 'Scanner',   aba: 'scanner',   cor: colors.primary, bg: colors.primaryLight },
    { icon: 'add-circle', label: 'Cadastrar', aba: 'cadastro',  cor: colors.success, bg: colors.successLight },
    { icon: 'cube',       label: 'Produtos',  aba: 'produtos',  cor: colors.warning, bg: colors.warningLight },
    { icon: 'bar-chart',  label: 'Relatório', aba: 'relatorio', cor: colors.danger,  bg: colors.dangerLight  },
  ]

  if (carregando) return (
    <View style={styles.centro}><ActivityIndicator size="large" color={colors.primary} /></View>
  )

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={recarregando} onRefresh={() => { setRecarregando(true); carregar() }} colors={[colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Cabeçalho */}
        <View style={styles.cabecalho}>
          <View>
            <Text style={styles.titulo}>Início</Text>
            <Text style={styles.subtitulo}>Visão geral do estoque</Text>
          </View>
          {!online && (
            <View style={styles.offlinePill}>
              <Ionicons name="cloud-offline-outline" size={13} color="#92400e" />
              <Text style={styles.offlineTexto}>Offline</Text>
            </View>
          )}
        </View>

        {/* Cards de stats */}
        <View style={styles.statsGrid}>
          {STAT_CARDS.map(s => (
            <View key={s.label} style={[styles.statCard, { backgroundColor: s.bg }]}>
              <View style={[styles.statIconBox, { backgroundColor: s.cor + '22' }]}>
                <Ionicons name={s.icon} size={18} color={s.cor} />
              </View>
              <Text style={[styles.statNumero, { color: s.cor }]}>{s.valor}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Acesso rápido */}
        <View style={styles.card}>
          <Text style={styles.sectionTitulo}>Acesso rápido</Text>
          <View style={styles.atalhoRow}>
            {ATALHOS.map(a => (
              <TouchableOpacity key={a.aba} style={styles.atalhoBtn} onPress={() => onNavegarPara(a.aba)} activeOpacity={0.7}>
                <View style={[styles.atalhoIconBox, { backgroundColor: a.bg }]}>
                  <Ionicons name={a.icon} size={22} color={a.cor} />
                </View>
                <Text style={styles.atalhoLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Alertas */}
        {alertas.length > 0 && (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="warning" size={16} color={colors.warning} />
              <Text style={styles.sectionTitulo}>Alertas</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeTexto}>{alertas.length}</Text>
              </View>
            </View>
            {alertas.map((p, i) => {
              const critico = p.quantidade_atual <= p.quantidade_minima
              const dias = diasParaVencer(p.data_validade)
              const vencProx = dias !== null && dias <= DIAS_ALERTA
              return (
                <View key={p.id} style={[styles.alertaItem, i === 0 && { borderTopWidth: 0 }]}>
                  <View style={styles.alertaDot}>
                    <Ionicons
                      name={p.quantidade_atual <= 0 ? 'close-circle' : 'warning'}
                      size={14}
                      color={p.quantidade_atual <= 0 ? colors.danger : colors.warning}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertaNome}>{p.nome}</Text>
                    <View style={styles.alertaBadges}>
                      {critico && (
                        <View style={[styles.miniBadge, { backgroundColor: p.quantidade_atual <= 0 ? colors.dangerLight : colors.warningLight }]}>
                          <Text style={[styles.miniBadgeTexto, { color: p.quantidade_atual <= 0 ? colors.danger : colors.warning }]}>
                            {p.quantidade_atual <= 0 ? 'Zerado' : `Crítico: ${p.quantidade_atual} ${p.unidade}`}
                          </Text>
                        </View>
                      )}
                      {vencProx && dias !== null && (
                        <View style={[styles.miniBadge, { backgroundColor: dias < 0 ? colors.dangerLight : colors.warningLight }]}>
                          <Text style={[styles.miniBadgeTexto, { color: dias < 0 ? colors.danger : colors.warning }]}>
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
          <View style={styles.sectionHeader}>
            <Ionicons name="swap-horizontal" size={16} color={colors.primary} />
            <Text style={styles.sectionTitulo}>Últimas movimentações</Text>
          </View>
          {ultimasMovs.length === 0 ? (
            <View style={styles.vazio}>
              <Ionicons name="document-text-outline" size={32} color={colors.textMuted} />
              <Text style={styles.vazioTexto}>Nenhuma movimentação registrada</Text>
            </View>
          ) : ultimasMovs.map((m, i) => {
            const cor = m.tipo === 'entrada' ? colors.success : m.tipo === 'saida' ? colors.danger : colors.warning
            const nome = m.produtos_estoque?.nome || m.produto_nome || '—'
            const unidade = m.produtos_estoque?.unidade || m.unidade || ''
            return (
              <View key={m.id ?? i} style={[styles.movItem, i === 0 && { borderTopWidth: 0 }]}>
                <View style={[styles.movIconBox, { backgroundColor: cor + '20' }]}>
                  <Ionicons
                    name={m.tipo === 'entrada' ? 'arrow-up' : m.tipo === 'saida' ? 'arrow-down' : 'sync'}
                    size={14}
                    color={cor}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.movNome} numberOfLines={1}>{nome}</Text>
                  <Text style={styles.movSub}>{formatarHora(m.created_at)}{m.destino ? ` · ${m.destino}` : ''}</Text>
                </View>
                <Text style={[styles.movQtd, { color: cor }]}>
                  {m.tipo === 'saida' ? '−' : '+'}{m.quantidade} {unidade}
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
  container:  { flex: 1, backgroundColor: colors.bg },
  centro:     { flex: 1, alignItems: 'center', justifyContent: 'center' },

  cabecalho:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo:      { fontSize: font.xl, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  subtitulo:   { fontSize: font.sm, color: colors.textMuted, marginTop: 2 },
  offlinePill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.warningLight, borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: 4 },
  offlineTexto:{ fontSize: 11, color: '#92400e', fontWeight: '700' },

  statsGrid:   { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard:    { width: '30%', flexGrow: 1, borderRadius: radii.lg, padding: 12, alignItems: 'center', gap: 6, ...(shadows.sm as object) },
  statIconBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statNumero:  { fontSize: font.xxl, fontWeight: '800' },
  statLabel:   { fontSize: font.xs, color: colors.textSub, fontWeight: '600', textAlign: 'center' },

  card:        { backgroundColor: colors.card, borderRadius: radii.lg, padding: 16, gap: 12, ...(shadows.sm as object) },
  sectionHeader:{ flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitulo:{ fontSize: font.base, fontWeight: '700', color: colors.text, flex: 1 },
  countBadge:  { backgroundColor: colors.warningLight, borderRadius: radii.full, paddingHorizontal: 8, paddingVertical: 2 },
  countBadgeTexto: { fontSize: 11, color: colors.warning, fontWeight: '700' },

  atalhoRow:   { flexDirection: 'row', gap: 10 },
  atalhoBtn:   { flex: 1, alignItems: 'center', gap: 6 },
  atalhoIconBox:{ width: 52, height: 52, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center' },
  atalhoLabel: { fontSize: 11, color: colors.textSub, fontWeight: '600' },

  alertaItem:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  alertaDot:   { marginTop: 2 },
  alertaNome:  { fontSize: font.base, fontWeight: '700', color: colors.text, marginBottom: 4 },
  alertaBadges:{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  miniBadge:   { borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2 },
  miniBadgeTexto: { fontSize: 11, fontWeight: '700' },

  movItem:     { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  movIconBox:  { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  movNome:     { fontSize: font.base, fontWeight: '700', color: colors.text },
  movSub:      { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  movQtd:      { fontSize: font.md, fontWeight: '800' },

  vazio:       { alignItems: 'center', paddingVertical: 20, gap: 8 },
  vazioTexto:  { color: colors.textMuted, fontSize: font.base },
})
