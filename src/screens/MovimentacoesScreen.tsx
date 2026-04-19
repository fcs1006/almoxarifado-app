import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, StyleSheet, FlatList, RefreshControl,
  TouchableOpacity, TextInput, ScrollView, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../lib/supabase'
import { getHistoricoLocal } from '../lib/db'
import { colors, radii, shadows, font } from '../theme'

function formatarData(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

interface Props { online: boolean; refresh: number }

export default function MovimentacoesScreen({ online, refresh }: Props) {
  const [movs, setMovs]                     = useState<any[]>([])
  const [carregando, setCarregando]         = useState(true)
  const [recarregando, setRecarregando]     = useState(false)
  const [filtroTipo, setFiltroTipo]         = useState('')
  const [filtroDe, setFiltroDe]             = useState('')
  const [filtroAte, setFiltroAte]           = useState('')
  const [mostrarFiltros, setMostrarFiltros] = useState(false)

  const carregar = useCallback(async () => {
    if (online) {
      let query = supabase
        .from('movimentacoes_estoque')
        .select('*, produtos_estoque(nome, unidade)')
        .order('created_at', { ascending: false })
        .limit(200)

      if (filtroTipo) query = query.eq('tipo', filtroTipo)
      if (filtroDe)   query = query.gte('created_at', filtroDe)
      if (filtroAte)  query = query.lte('created_at', filtroAte + 'T23:59:59')

      const { data } = await query
      setMovs(data || [])
    } else {
      const data = await getHistoricoLocal(100)
      setMovs(data)
    }
    setCarregando(false)
    setRecarregando(false)
  }, [online, filtroTipo, filtroDe, filtroAte])

  useEffect(() => { carregar() }, [refresh, carregar])

  type TipoKey = 'entrada' | 'saida' | 'ajuste'
  const cfg: Record<TipoKey, { bg: string; cor: string; label: string; borda: string; icon: any }> = {
    entrada: { bg: colors.successLight, cor: colors.success, label: 'Entrada', borda: '#bbf7d0', icon: 'arrow-up-circle'   },
    saida:   { bg: colors.dangerLight,  cor: colors.danger,  label: 'Saída',   borda: '#fecaca', icon: 'arrow-down-circle' },
    ajuste:  { bg: colors.warningLight, cor: colors.warning, label: 'Ajuste',  borda: '#fde68a', icon: 'sync-circle'       },
  }

  function limparFiltros() {
    setFiltroTipo('')
    setFiltroDe('')
    setFiltroAte('')
  }

  const temFiltro = filtroTipo || filtroDe || filtroAte

  const TIPO_FILTROS = [
    { id: '',        label: 'Todos',   icon: 'list'             as const },
    { id: 'entrada', label: 'Entrada', icon: 'arrow-up-circle'  as const },
    { id: 'saida',   label: 'Saída',   icon: 'arrow-down-circle'as const },
    { id: 'ajuste',  label: 'Ajuste',  icon: 'sync-circle'      as const },
  ]

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.cabecalho}>
        <View>
          <View style={styles.headerTitulo}>
            <Ionicons name="swap-horizontal" size={22} color={colors.primary} />
            <Text style={styles.titulo}>Movimentações</Text>
          </View>
          <Text style={styles.sub}>
            {online ? `${movs.length} registros` : 'Histórico local (offline)'}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.btnFiltro, temFiltro && styles.btnFiltroAtivo]}
          onPress={() => setMostrarFiltros(v => !v)}
          activeOpacity={0.7}
        >
          <Ionicons
            name={mostrarFiltros ? 'chevron-up' : 'options'}
            size={16}
            color={temFiltro ? 'white' : colors.textSub}
          />
          <Text style={[styles.btnFiltroTexto, temFiltro && { color: 'white' }]}>
            {temFiltro ? 'Filtros ativos' : 'Filtrar'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Painel de filtros */}
      {mostrarFiltros && (
        <View style={styles.filtroCard}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 12 }}>
            {TIPO_FILTROS.map(t => (
              <TouchableOpacity
                key={t.id}
                style={[styles.chip, filtroTipo === t.id && styles.chipAtivo]}
                onPress={() => setFiltroTipo(t.id)}
                activeOpacity={0.7}
              >
                <Ionicons name={t.icon} size={13} color={filtroTipo === t.id ? 'white' : colors.textSub} />
                <Text style={[styles.chipTexto, filtroTipo === t.id && { color: 'white' }]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.filtroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.filtroLabel}>De</Text>
              <View style={styles.filtroInputWrap}>
                <Ionicons name="calendar-outline" size={14} color={colors.textMuted} style={{ marginRight: 6 }} />
                <TextInput
                  style={styles.filtroInput}
                  value={filtroDe}
                  onChangeText={setFiltroDe}
                  placeholder="AAAA-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  maxLength={10}
                />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.filtroLabel}>Até</Text>
              <View style={styles.filtroInputWrap}>
                <Ionicons name="calendar-outline" size={14} color={colors.textMuted} style={{ marginRight: 6 }} />
                <TextInput
                  style={styles.filtroInput}
                  value={filtroAte}
                  onChangeText={setFiltroAte}
                  placeholder="AAAA-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  maxLength={10}
                />
              </View>
            </View>
          </View>

          <View style={styles.filtroAcoes}>
            <TouchableOpacity
              style={styles.btnBuscar}
              onPress={() => { setMostrarFiltros(false); carregar() }}
              activeOpacity={0.8}
            >
              <Ionicons name="search" size={15} color="white" />
              <Text style={styles.btnBuscarTexto}>Buscar</Text>
            </TouchableOpacity>
            {temFiltro && (
              <TouchableOpacity style={styles.btnLimpar} onPress={limparFiltros} activeOpacity={0.7}>
                <Ionicons name="close-circle-outline" size={15} color={colors.textSub} />
                <Text style={styles.btnLimparTexto}>Limpar</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {carregando ? (
        <View style={styles.centro}><ActivityIndicator size="large" color={colors.primary} /></View>
      ) : (
        <FlatList
          data={movs}
          keyExtractor={(m, i) => String(m.id ?? i)}
          refreshControl={<RefreshControl refreshing={recarregando} onRefresh={() => { setRecarregando(true); carregar() }} colors={[colors.primary]} />}
          contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 30 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: m }) => {
            const tipo = m.tipo as TipoKey
            const c = cfg[tipo] || cfg.ajuste
            const nome = m.produtos_estoque?.nome || m.produto_nome || '—'
            const unidade = m.produtos_estoque?.unidade || m.unidade || ''
            const pendente = m.enviado === 0
            return (
              <View style={[styles.card, { borderLeftColor: c.borda }]}>
                <View style={styles.cardTopo}>
                  <View style={[styles.iconBox, { backgroundColor: c.cor + '20' }]}>
                    <Ionicons name={c.icon} size={18} color={c.cor} />
                  </View>
                  <View style={styles.topoDireita}>
                    <View style={[styles.tipoBadge, { backgroundColor: c.cor + '18' }]}>
                      <Text style={[styles.tipoTexto, { color: c.cor }]}>{c.label}</Text>
                    </View>
                    <View style={styles.metaDireita}>
                      {pendente && (
                        <View style={styles.pendentePill}>
                          <Ionicons name="time-outline" size={10} color="#d97706" />
                          <Text style={styles.pendenteTexto}>Pendente</Text>
                        </View>
                      )}
                      <Text style={styles.hora}>{formatarData(m.created_at)}</Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.nomeProduto}>{nome}</Text>

                <View style={styles.rodape}>
                  <Text style={[styles.qtd, { color: c.cor }]}>
                    {m.tipo === 'saida' ? '−' : '+'}{m.quantidade} {unidade}
                  </Text>
                  {m.quantidade_antes !== undefined && (
                    <Text style={styles.detalhe}>{m.quantidade_antes} → {m.quantidade_depois}</Text>
                  )}
                  {m.destino ? (
                    <View style={styles.tag}>
                      <Ionicons name="arrow-forward-outline" size={10} color={colors.textSub} />
                      <Text style={styles.tagTexto}>{m.destino}</Text>
                    </View>
                  ) : null}
                  {m.motivo && !m.destino ? (
                    <View style={styles.tag}>
                      <Text style={styles.tagTexto}>{m.motivo}</Text>
                    </View>
                  ) : null}
                  {m.usuario_nome ? (
                    <View style={styles.userTag}>
                      <Ionicons name="person-outline" size={10} color={colors.textMuted} />
                      <Text style={styles.detalhe}>{m.usuario_nome}</Text>
                    </View>
                  ) : null}
                </View>

                {m.observacao ? <Text style={styles.obs}>{m.observacao}</Text> : null}
              </View>
            )
          }}
          ListEmptyComponent={
            <View style={styles.centro}>
              <Ionicons name="document-text-outline" size={48} color={colors.textMuted} />
              <Text style={styles.vazio}>{online ? 'Nenhuma movimentação no período.' : 'Sem histórico local.'}</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.bg },
  cabecalho:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 10 },
  headerTitulo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo:       { fontSize: font.xl, fontWeight: '800', color: colors.text },
  sub:          { fontSize: font.xs, color: colors.textMuted, marginTop: 2, marginLeft: 30 },

  btnFiltro:      { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.card },
  btnFiltroAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  btnFiltroTexto: { fontSize: font.sm, fontWeight: '700', color: colors.textSub },

  filtroCard:  { backgroundColor: colors.card, marginHorizontal: 12, borderRadius: radii.lg, padding: 14, marginBottom: 8, ...(shadows.sm as object) },
  filtroRow:   { flexDirection: 'row', gap: 10 },
  filtroLabel: { fontSize: font.xs, color: colors.textSub, fontWeight: '600', marginBottom: 6 },
  filtroInputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radii.sm, paddingHorizontal: 10, backgroundColor: colors.bg },
  filtroInput: { flex: 1, paddingVertical: 10, fontSize: font.base, color: colors.text },
  filtroAcoes: { flexDirection: 'row', gap: 8, marginTop: 12 },
  btnBuscar:   { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.primary, borderRadius: radii.sm, paddingVertical: 10 },
  btnBuscarTexto: { color: 'white', fontWeight: '700', fontSize: font.base },
  btnLimpar:   { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: radii.sm, paddingHorizontal: 16, paddingVertical: 10 },
  btnLimparTexto: { color: colors.textSub, fontWeight: '700' },

  chip:        { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.border, borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.card },
  chipAtivo:   { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTexto:   { fontSize: font.sm, color: colors.textSub, fontWeight: '600' },

  centro:      { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  vazio:       { color: colors.textMuted, fontSize: font.base, textAlign: 'center' },

  card:        { backgroundColor: colors.card, borderRadius: radii.lg, padding: 14, borderLeftWidth: 4, gap: 8, ...(shadows.sm as object) },
  cardTopo:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox:     { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  topoDireita: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tipoBadge:   { borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 3 },
  tipoTexto:   { fontSize: font.sm, fontWeight: '700' },
  metaDireita: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pendentePill:{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.warningLight, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2 },
  pendenteTexto: { fontSize: 10, color: '#d97706', fontWeight: '700' },
  hora:        { fontSize: 11, color: colors.textMuted },
  nomeProduto: { fontSize: font.md, fontWeight: '700', color: colors.text },
  rodape:      { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' },
  qtd:         { fontSize: font.lg, fontWeight: '800' },
  detalhe:     { fontSize: font.sm, color: colors.textSub },
  tag:         { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.05)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: radii.sm },
  tagTexto:    { fontSize: font.sm, color: colors.textSub },
  userTag:     { flexDirection: 'row', alignItems: 'center', gap: 3 },
  obs:         { fontSize: font.sm, color: colors.textSub, fontStyle: 'italic' },
})
