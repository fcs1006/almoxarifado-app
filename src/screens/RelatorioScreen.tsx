import React, { useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, TextInput,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../lib/supabase'
import { getProdutos } from '../lib/db'
import { colors, radii, shadows, font } from '../theme'

const DIAS_ALERTA = 30

function diasParaVencer(data: string | null) {
  if (!data) return null
  const hoje = new Date(); hoje.setHours(0,0,0,0)
  return Math.floor((new Date(data + 'T00:00:00').getTime() - hoje.getTime()) / 86400000)
}

type TipoRel = 'estoque' | 'criticos' | 'zerados' | 'vencendo' | 'vencidos' | 'movimentacoes'

const TIPOS_REL: { id: TipoRel; label: string; icon: any; cor: string; servidor: boolean }[] = [
  { id: 'estoque',       label: 'Estoque atual',       icon: 'cube',            cor: colors.primary, servidor: false },
  { id: 'criticos',      label: 'Estoque crítico',     icon: 'warning',         cor: colors.warning, servidor: false },
  { id: 'zerados',       label: 'Produtos zerados',    icon: 'close-circle',    cor: colors.danger,  servidor: false },
  { id: 'vencendo',      label: 'Vencendo em 30 dias', icon: 'time',            cor: colors.warning, servidor: false },
  { id: 'vencidos',      label: 'Produtos vencidos',   icon: 'calendar',        cor: colors.danger,  servidor: false },
  { id: 'movimentacoes', label: 'Movimentações',       icon: 'swap-horizontal', cor: colors.primary, servidor: true  },
]

interface Props { online: boolean }

export default function RelatorioScreen({ online }: Props) {
  const [tipo, setTipo]       = useState<TipoRel>('estoque')
  const [de, setDe]           = useState('')
  const [ate, setAte]         = useState('')
  const [dados, setDados]     = useState<any[]>([])
  const [gerando, setGerando] = useState(false)
  const [gerado, setGerado]   = useState(false)

  async function gerar() {
    setGerando(true)
    setGerado(false)

    try {
      if (tipo === 'movimentacoes') {
        if (!online) { alert('Relatório de movimentações requer internet.'); setGerando(false); return }
        let query = supabase
          .from('movimentacoes_estoque')
          .select('*, produtos_estoque(nome, unidade)')
          .order('created_at', { ascending: false })
          .limit(1000)
        if (de)  query = query.gte('created_at', de)
        if (ate) query = query.lte('created_at', ate + 'T23:59:59')
        const { data } = await query
        setDados(data || [])
      } else {
        let lista = await getProdutos()
        if (tipo === 'criticos')  lista = lista.filter(p => p.quantidade_atual > 0 && p.quantidade_atual <= p.quantidade_minima)
        if (tipo === 'zerados')   lista = lista.filter(p => p.quantidade_atual <= 0)
        if (tipo === 'vencendo')  lista = lista.filter(p => { const d = diasParaVencer(p.data_validade); return d !== null && d >= 0 && d <= DIAS_ALERTA })
        if (tipo === 'vencidos')  lista = lista.filter(p => { const d = diasParaVencer(p.data_validade); return d !== null && d < 0 })
        setDados(lista)
      }
      setGerado(true)
    } finally {
      setGerando(false)
    }
  }

  function formatarData(iso: string) {
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  }

  const tipoSel = TIPOS_REL.find(t => t.id === tipo)!

  const resumo = tipo === 'movimentacoes' ? {
    entradas: dados.filter(m => m.tipo === 'entrada').reduce((s, m) => s + m.quantidade, 0),
    saidas:   dados.filter(m => m.tipo === 'saida').reduce((s, m) => s + m.quantidade, 0),
    total:    dados.length,
  } : {
    totalItens: dados.length,
    totalQtd:   dados.reduce((s: number, p: any) => s + p.quantidade_atual, 0),
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Ionicons name="bar-chart" size={22} color={colors.primary} />
        <Text style={styles.titulo}>Relatórios</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>

        {/* Seletor de tipo */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Tipo de relatório</Text>
          <View style={styles.tiposGrid}>
            {TIPOS_REL.map(t => {
              const isAtivo = tipo === t.id
              const bloqueado = t.servidor && !online
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[
                    styles.tipoItem,
                    isAtivo && { backgroundColor: t.cor + '18', borderColor: t.cor },
                    bloqueado && { opacity: 0.45 },
                  ]}
                  onPress={() => { if (!bloqueado) { setTipo(t.id); setGerado(false) } }}
                  activeOpacity={0.7}
                >
                  <View style={[styles.tipoIconBox, { backgroundColor: isAtivo ? t.cor : colors.bg }]}>
                    <Ionicons name={t.icon} size={18} color={isAtivo ? 'white' : t.cor} />
                  </View>
                  <Text style={[styles.tipoLabel, isAtivo && { color: t.cor, fontWeight: '700' }]}>{t.label}</Text>
                  {isAtivo && <Ionicons name="checkmark-circle" size={16} color={t.cor} />}
                  {bloqueado && <Ionicons name="wifi-outline" size={14} color={colors.textMuted} />}
                </TouchableOpacity>
              )
            })}
          </View>
        </View>

        {/* Filtro de data (só movimentações) */}
        {tipo === 'movimentacoes' && (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Período (opcional)</Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subLabel}>De</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="calendar-outline" size={14} color={colors.textMuted} style={{ marginRight: 6 }} />
                  <TextInput
                    style={styles.input}
                    value={de}
                    onChangeText={setDe}
                    placeholder="AAAA-MM-DD"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    maxLength={10}
                  />
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.subLabel}>Até</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="calendar-outline" size={14} color={colors.textMuted} style={{ marginRight: 6 }} />
                  <TextInput
                    style={styles.input}
                    value={ate}
                    onChangeText={setAte}
                    placeholder="AAAA-MM-DD"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    maxLength={10}
                  />
                </View>
              </View>
            </View>
          </View>
        )}

        {tipoSel.servidor && !online && (
          <View style={styles.avisoOffline}>
            <Ionicons name="wifi-outline" size={18} color="#92400e" />
            <Text style={styles.avisoTexto}>Relatório de movimentações requer internet</Text>
          </View>
        )}

        {/* Botão gerar */}
        <TouchableOpacity
          style={[styles.btnGerar, { backgroundColor: tipoSel.cor }, (gerando || (tipoSel.servidor && !online)) && { opacity: 0.5 }]}
          onPress={gerar}
          disabled={gerando || (tipoSel.servidor && !online)}
          activeOpacity={0.8}
        >
          {gerando ? (
            <ActivityIndicator color="white" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name={tipoSel.icon} size={20} color="white" />
              <Text style={styles.btnGerarTexto}>Gerar relatório</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Resultados */}
        {gerado && (
          <View style={styles.card}>
            {/* Resumo */}
            <View style={[styles.resumoHeader, { borderLeftColor: tipoSel.cor }]}>
              <Ionicons name={tipoSel.icon} size={16} color={tipoSel.cor} />
              <Text style={[styles.resumoTitulo, { color: tipoSel.cor }]}>{tipoSel.label}</Text>
            </View>

            <View style={styles.resumoRow}>
              {tipo === 'movimentacoes' ? (
                <>
                  <View style={styles.resumoItem}>
                    <Text style={[styles.resumoNum, { color: colors.success }]}>+{resumo.entradas}</Text>
                    <Text style={styles.resumoLabel}>Entradas</Text>
                  </View>
                  <View style={styles.resumoSep} />
                  <View style={styles.resumoItem}>
                    <Text style={[styles.resumoNum, { color: colors.danger }]}>−{resumo.saidas}</Text>
                    <Text style={styles.resumoLabel}>Saídas</Text>
                  </View>
                  <View style={styles.resumoSep} />
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoNum}>{resumo.total}</Text>
                    <Text style={styles.resumoLabel}>Total</Text>
                  </View>
                </>
              ) : (
                <View style={styles.resumoItem}>
                  <Text style={[styles.resumoNum, { color: tipoSel.cor }]}>{resumo.totalItens}</Text>
                  <Text style={styles.resumoLabel}>Produto{resumo.totalItens !== 1 ? 's' : ''}</Text>
                </View>
              )}
            </View>

            {/* Lista */}
            {dados.length === 0 ? (
              <View style={styles.vazioBox}>
                <Ionicons name="document-text-outline" size={32} color={colors.textMuted} />
                <Text style={styles.vazio}>Nenhum registro encontrado.</Text>
              </View>
            ) : tipo === 'movimentacoes' ? (
              dados.map((m, i) => {
                const cor = m.tipo === 'entrada' ? colors.success : m.tipo === 'saida' ? colors.danger : colors.warning
                return (
                  <View key={m.id ?? i} style={[styles.linhaMov, i === 0 && { borderTopWidth: 0 }]}>
                    <View style={[styles.movIconBox, { backgroundColor: cor + '20' }]}>
                      <Ionicons
                        name={m.tipo === 'entrada' ? 'arrow-up' : m.tipo === 'saida' ? 'arrow-down' : 'sync'}
                        size={14}
                        color={cor}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.movNome}>{m.produtos_estoque?.nome || '—'}</Text>
                      <Text style={styles.movSub}>{formatarData(m.created_at)}{m.destino ? ` · ${m.destino}` : ''}</Text>
                    </View>
                    <Text style={[styles.movQtd, { color: cor }]}>
                      {m.tipo === 'saida' ? '−' : '+'}{m.quantidade}
                    </Text>
                  </View>
                )
              })
            ) : (
              dados.map((p, i) => {
                const dias = diasParaVencer(p.data_validade)
                return (
                  <View key={p.id ?? i} style={[styles.linhaProd, i === 0 && { borderTopWidth: 0 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prodNome}>{p.nome}</Text>
                      {p.localizacao ? (
                        <View style={styles.locRow}>
                          <Ionicons name="location-outline" size={11} color={colors.textMuted} />
                          <Text style={styles.prodSub}>{p.localizacao}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.prodQtd}>{p.quantidade_atual} {p.unidade}</Text>
                      {dias !== null && (
                        <Text style={{ fontSize: 11, color: dias < 0 ? colors.danger : colors.warning, fontWeight: '600' }}>
                          {dias < 0 ? 'Vencido' : `${dias}d`}
                        </Text>
                      )}
                    </View>
                  </View>
                )
              })
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header:    { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, paddingBottom: 8 },
  titulo:    { fontSize: font.xl, fontWeight: '800', color: colors.text },

  card:         { backgroundColor: colors.card, borderRadius: radii.lg, padding: 16, gap: 12, ...(shadows.sm as object) },
  sectionLabel: { fontSize: font.sm, fontWeight: '700', color: colors.text },
  subLabel:     { fontSize: font.xs, color: colors.textMuted, fontWeight: '600', marginBottom: 6 },

  tiposGrid:    { gap: 8 },
  tipoItem:     { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  tipoIconBox:  { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tipoLabel:    { flex: 1, fontSize: font.base, color: colors.textSub, fontWeight: '600' },

  row:          { flexDirection: 'row', gap: 10 },
  inputWrap:    { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radii.sm, paddingHorizontal: 10, backgroundColor: colors.bg },
  input:        { flex: 1, paddingVertical: 10, fontSize: font.base, color: colors.text },

  avisoOffline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.warningLight, borderRadius: radii.md, padding: 12 },
  avisoTexto:   { color: '#92400e', fontSize: font.sm, fontWeight: '600', flex: 1 },

  btnGerar:     { borderRadius: radii.lg, padding: 16, alignItems: 'center' },
  btnGerarTexto:{ color: 'white', fontWeight: '800', fontSize: font.md },

  resumoHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, borderLeftWidth: 3, paddingLeft: 10, marginBottom: 4 },
  resumoTitulo: { fontSize: font.base, fontWeight: '700' },
  resumoRow:    { flexDirection: 'row', gap: 0, borderRadius: radii.md, backgroundColor: colors.bg, padding: 12 },
  resumoItem:   { flex: 1, alignItems: 'center', gap: 2 },
  resumoSep:    { width: 1, backgroundColor: colors.border },
  resumoNum:    { fontSize: font.xxl, fontWeight: '800', color: colors.text },
  resumoLabel:  { fontSize: font.xs, color: colors.textMuted, fontWeight: '600' },

  vazioBox:   { alignItems: 'center', paddingVertical: 20, gap: 8 },
  vazio:      { color: colors.textMuted, textAlign: 'center', fontSize: font.base },

  linhaMov:   { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.divider },
  movIconBox: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  movNome:    { fontSize: font.sm, fontWeight: '700', color: colors.text },
  movSub:     { fontSize: font.xs, color: colors.textMuted, marginTop: 1 },
  movQtd:     { fontSize: font.base, fontWeight: '800' },

  linhaProd:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.divider },
  locRow:     { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  prodNome:   { fontSize: font.sm, fontWeight: '700', color: colors.text },
  prodSub:    { fontSize: font.xs, color: colors.textMuted },
  prodQtd:    { fontSize: font.base, fontWeight: '800', color: colors.text },
})
