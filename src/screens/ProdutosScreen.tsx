import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  RefreshControl, Modal, ScrollView, Alert, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../lib/supabase'
import { getProdutos, getCategorias, upsertProdutos, salvarMovimentacaoPendente } from '../lib/db'
import { sincronizarPendentes } from '../lib/sync'
import { Produto, Categoria } from '../types'
import { colors, radii, shadows, font } from '../theme'

const DESTINOS = ['Abilio', 'Academia', 'Farmácia', 'Francisco', 'Laboratório', 'Secretaria', 'Urgência', 'Vigilancia', 'Outro setor']
const ORIGENS  = ['Compra', 'Doação', 'Transferência interna', 'Devolução', 'Outro']

function diasParaVencer(data: string | null) {
  if (!data) return null
  const hoje = new Date(); hoje.setHours(0,0,0,0)
  return Math.floor((new Date(data + 'T00:00:00').getTime() - hoje.getTime()) / 86400000)
}

function statusEstoque(p: Produto) {
  if (p.quantidade_atual <= 0)                    return { label: 'Zerado',  cor: colors.danger,  bg: colors.dangerLight  }
  if (p.quantidade_atual <= p.quantidade_minima)  return { label: 'Crítico', cor: colors.warning, bg: colors.warningLight }
  return { label: 'OK', cor: colors.success, bg: colors.successLight }
}

interface Props { online: boolean; refresh: number; onMovimento: () => void; usuario: any }

export default function ProdutosScreen({ online, refresh, onMovimento, usuario }: Props) {
  const [produtos, setProdutos]       = useState<Produto[]>([])
  const [categorias, setCategorias]   = useState<Categoria[]>([])
  const [busca, setBusca]             = useState('')
  const [filtroCat, setFiltroCat]     = useState('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [carregando, setCarregando]   = useState(true)
  const [recarregando, setRecarregando] = useState(false)

  const [modalMov, setModalMov]       = useState(false)
  const [produtoSel, setProdutoSel]   = useState<Produto | null>(null)
  const [tipoMov, setTipoMov]         = useState<'entrada' | 'saida' | 'ajuste'>('saida')
  const [qtdMov, setQtdMov]           = useState('1')
  const [destinoMov, setDestinoMov]   = useState('')
  const [motivoMov, setMotivoMov]     = useState('')
  const [salvandoMov, setSalvandoMov] = useState(false)

  const carregar = useCallback(async (b = busca) => {
    let lista = await getProdutos(b)
    if (filtroCat) lista = lista.filter(p => p.categoria_id === filtroCat)
    if (filtroStatus === 'critico')  lista = lista.filter(p => p.quantidade_atual > 0 && p.quantidade_atual <= p.quantidade_minima)
    if (filtroStatus === 'zerado')   lista = lista.filter(p => p.quantidade_atual <= 0)
    if (filtroStatus === 'vencendo') lista = lista.filter(p => { const d = diasParaVencer(p.data_validade); return d !== null && d <= 30 })
    setProdutos(lista)
    setCarregando(false)
    setRecarregando(false)
  }, [busca, filtroCat, filtroStatus])

  useEffect(() => { getCategorias().then(setCategorias) }, [refresh])
  useEffect(() => { carregar() }, [refresh, filtroCat, filtroStatus])
  useEffect(() => {
    const t = setTimeout(() => carregar(busca), 300)
    return () => clearTimeout(t)
  }, [busca])

  function abrirMov(p: Produto, tipo: 'entrada' | 'saida' | 'ajuste' = 'saida') {
    setProdutoSel(p)
    setTipoMov(tipo)
    setQtdMov('1')
    setDestinoMov('')
    setMotivoMov('')
    setModalMov(true)
  }

  async function registrarMov() {
    if (!produtoSel) return
    const qtd = parseFloat(qtdMov)
    if (!qtd || qtd <= 0) { Alert.alert('Quantidade inválida'); return }
    if (tipoMov === 'saida' && !destinoMov) { Alert.alert('Informe o destino'); return }
    setSalvandoMov(true)

    await salvarMovimentacaoPendente({
      produto_id: produtoSel.id,
      tipo: tipoMov,
      quantidade: qtd,
      destino: tipoMov === 'saida' ? destinoMov : '',
      motivo: tipoMov !== 'saida' ? motivoMov : '',
      observacao: '',
      usuario_nome: usuario?.nome || '',
    })
    if (online) await sincronizarPendentes()
    setSalvandoMov(false)
    setModalMov(false)
    onMovimento()
    Alert.alert(
      'Registrado!',
      `${tipoMov === 'entrada' ? 'Entrada' : tipoMov === 'saida' ? 'Saída' : 'Ajuste'} de ${qtd} ${produtoSel.unidade} registrado${online ? '.' : '.\n⚠️ Será sincronizado quando houver internet.'}`
    )
  }

  async function inativar(p: Produto) {
    if (!online) { Alert.alert('Sem internet', 'Necessário para inativar.'); return }
    Alert.alert('Inativar', `Deseja inativar "${p.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Inativar', style: 'destructive', onPress: async () => {
        await supabase.from('produtos_estoque').update({ ativo: false }).eq('id', p.id)
        await upsertProdutos([{ ...p, ativo: false }])
        onMovimento()
      }},
    ])
  }

  const MOV_CFG = {
    saida:   { cor: colors.danger,  bg: colors.dangerLight,  icon: 'arrow-down-circle' as const, label: 'Saída'   },
    entrada: { cor: colors.success, bg: colors.successLight, icon: 'arrow-up-circle'   as const, label: 'Entrada' },
    ajuste:  { cor: colors.warning, bg: colors.warningLight, icon: 'sync-circle'       as const, label: 'Ajuste'  },
  }

  function ProdutoCard({ item }: { item: Produto }) {
    const st   = statusEstoque(item)
    const dias = diasParaVencer(item.data_validade)
    const qtdCor = item.quantidade_atual <= 0 ? colors.danger : item.quantidade_atual <= item.quantidade_minima ? colors.warning : colors.text

    return (
      <View style={styles.card}>
        {/* Topo */}
        <View style={styles.cardTopo}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.nomeProduto} numberOfLines={2}>{item.nome}</Text>
            {item.codigo_barras && (
              <View style={styles.codigoRow}>
                <Ionicons name="barcode-outline" size={11} color={colors.textMuted} />
                <Text style={styles.codigo}>{item.codigo_barras}</Text>
              </View>
            )}
          </View>
          <View style={[styles.stBadge, { backgroundColor: st.bg }]}>
            <Text style={[styles.stTexto, { color: st.cor }]}>{st.label}</Text>
          </View>
        </View>

        {/* Quantidade */}
        <View style={styles.cardMeio}>
          <Text style={[styles.qtdNum, { color: qtdCor }]}>{item.quantidade_atual}</Text>
          <Text style={styles.unidade}> {item.unidade}</Text>
          {item.localizacao ? (
            <View style={styles.locRow}>
              <Ionicons name="location-outline" size={12} color={colors.textMuted} />
              <Text style={styles.loc}>{item.localizacao}</Text>
            </View>
          ) : null}
        </View>

        {/* Tags */}
        <View style={styles.cardTags}>
          {item.categorias_estoque && (
            <View style={[styles.tag, { backgroundColor: (item.categorias_estoque.cor || '#6b7280') + '22' }]}>
              <Text style={[styles.tagTexto, { color: item.categorias_estoque.cor || '#6b7280' }]}>
                {item.categorias_estoque.nome}
              </Text>
            </View>
          )}
          {dias !== null && dias <= 30 && (
            <View style={[styles.tag, { backgroundColor: dias < 0 ? colors.dangerLight : colors.warningLight }]}>
              <Ionicons name="time-outline" size={10} color={dias < 0 ? colors.danger : colors.warning} />
              <Text style={[styles.tagTexto, { color: dias < 0 ? colors.danger : colors.warning }]}>
                {dias < 0 ? 'Vencido' : `Vence em ${dias}d`}
              </Text>
            </View>
          )}
        </View>

        {/* Ações */}
        <View style={styles.cardAcoes}>
          {(['saida', 'entrada', 'ajuste'] as const).map(t => (
            <TouchableOpacity
              key={t}
              style={[styles.btnAcao, { backgroundColor: MOV_CFG[t].bg }]}
              onPress={() => abrirMov(item, t)}
              activeOpacity={0.7}
            >
              <Ionicons name={MOV_CFG[t].icon} size={14} color={MOV_CFG[t].cor} />
              <Text style={[styles.btnAcaoTexto, { color: MOV_CFG[t].cor }]}>{MOV_CFG[t].label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.btnAcao, { backgroundColor: colors.bg }]}
            onPress={() => inativar(item)}
            activeOpacity={0.7}
          >
            <Ionicons name="trash-outline" size={14} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  const FILTRO_STATUS = [
    { id: '',         label: 'Todos',    icon: 'list'           as const },
    { id: 'critico',  label: 'Crítico',  icon: 'warning'        as const },
    { id: 'zerado',   label: 'Zerado',   icon: 'close-circle'   as const },
    { id: 'vencendo', label: 'Vencendo', icon: 'time'           as const },
  ]

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitulo}>
          <Ionicons name="cube" size={22} color={colors.primary} />
          <Text style={styles.titulo}>Produtos</Text>
        </View>
        <Text style={styles.total}>{produtos.length} item{produtos.length !== 1 ? 's' : ''}</Text>
      </View>

      {/* Busca */}
      <View style={styles.buscaWrap}>
        <Ionicons name="search" size={18} color={colors.textMuted} style={styles.buscaIcon} />
        <TextInput
          style={styles.buscaInput}
          placeholder="Buscar produto..."
          placeholderTextColor={colors.textMuted}
          value={busca}
          onChangeText={setBusca}
          clearButtonMode="while-editing"
        />
      </View>

      {/* Filtro categoria */}
      {categorias.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtroRow}>
          <TouchableOpacity style={[styles.chip, !filtroCat && styles.chipAtivo]} onPress={() => setFiltroCat('')}>
            <Text style={[styles.chipTexto, !filtroCat && styles.chipTextoAtivo]}>Todas</Text>
          </TouchableOpacity>
          {categorias.map(c => (
            <TouchableOpacity
              key={c.id}
              style={[styles.chip, filtroCat === c.id && { backgroundColor: c.cor, borderColor: c.cor }]}
              onPress={() => setFiltroCat(filtroCat === c.id ? '' : c.id)}
            >
              <Text style={[styles.chipTexto, filtroCat === c.id && { color: 'white' }]}>{c.nome}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Filtro status */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtroRow}>
        {FILTRO_STATUS.map(f => (
          <TouchableOpacity
            key={f.id}
            style={[styles.chip, filtroStatus === f.id && styles.chipAtivo]}
            onPress={() => setFiltroStatus(f.id)}
          >
            <Ionicons name={f.icon} size={12} color={filtroStatus === f.id ? 'white' : colors.textSub} />
            <Text style={[styles.chipTexto, filtroStatus === f.id && styles.chipTextoAtivo]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {carregando ? (
        <View style={styles.centro}><ActivityIndicator size="large" color={colors.primary} /></View>
      ) : (
        <FlatList
          data={produtos}
          keyExtractor={p => p.id}
          renderItem={({ item }) => <ProdutoCard item={item} />}
          contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 30 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={recarregando} onRefresh={() => { setRecarregando(true); carregar() }} colors={[colors.primary]} />}
          ListEmptyComponent={
            <View style={styles.centro}>
              <Ionicons name="cube-outline" size={48} color={colors.textMuted} />
              <Text style={styles.vazio}>{busca ? 'Nenhum produto encontrado' : 'Sem produtos. Faça uma sincronização.'}</Text>
            </View>
          }
        />
      )}

      {/* Modal movimentação */}
      <Modal visible={modalMov} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {/* Handle */}
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitulo} numberOfLines={2}>{produtoSel?.nome}</Text>
                {produtoSel && (
                  <Text style={styles.estoqueAtual}>
                    Estoque: <Text style={{ fontWeight: '800', color: colors.text }}>{produtoSel.quantidade_atual} {produtoSel.unidade}</Text>
                  </Text>
                )}
              </View>
              <TouchableOpacity onPress={() => setModalMov(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={colors.textSub} />
              </TouchableOpacity>
            </View>

            {/* Tipo */}
            <View style={styles.tipoRow}>
              {(['saida', 'entrada', 'ajuste'] as const).map(t => (
                <TouchableOpacity
                  key={t}
                  style={[styles.tipoBotao, tipoMov === t && { backgroundColor: MOV_CFG[t].cor, borderColor: MOV_CFG[t].cor }]}
                  onPress={() => setTipoMov(t)}
                  activeOpacity={0.8}
                >
                  <Ionicons name={MOV_CFG[t].icon} size={16} color={tipoMov === t ? 'white' : colors.textSub} />
                  <Text style={[styles.tipoTexto, tipoMov === t && { color: 'white' }]}>{MOV_CFG[t].label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Quantidade</Text>
            <TextInput
              style={styles.inputModal}
              value={qtdMov}
              onChangeText={setQtdMov}
              keyboardType="numeric"
              placeholder="1"
              placeholderTextColor={colors.textMuted}
            />

            {tipoMov === 'saida' && (
              <>
                <Text style={styles.label}>Destino *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                  {DESTINOS.map(d => (
                    <TouchableOpacity key={d} style={[styles.chip, destinoMov === d && styles.chipAtivo]} onPress={() => setDestinoMov(d)}>
                      <Text style={[styles.chipTexto, destinoMov === d && styles.chipTextoAtivo]}>{d}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            {tipoMov !== 'saida' && (
              <>
                <Text style={styles.label}>{tipoMov === 'entrada' ? 'Origem' : 'Motivo'}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                  {ORIGENS.map(o => (
                    <TouchableOpacity key={o} style={[styles.chip, motivoMov === o && styles.chipAtivo]} onPress={() => setMotivoMov(o)}>
                      <Text style={[styles.chipTexto, motivoMov === o && styles.chipTextoAtivo]}>{o}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            <TouchableOpacity
              style={[styles.btnRegistrar, { backgroundColor: tipoMov === 'saida' ? colors.danger : tipoMov === 'entrada' ? colors.success : colors.warning }, salvandoMov && { opacity: 0.6 }]}
              onPress={registrarMov}
              disabled={salvandoMov}
              activeOpacity={0.8}
            >
              {salvandoMov
                ? <ActivityIndicator color="white" />
                : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name={MOV_CFG[tipoMov].icon} size={18} color="white" />
                    <Text style={styles.btnRegistrarTexto}>Confirmar {MOV_CFG[tipoMov].label}</Text>
                  </View>
                )
              }
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.bg },

  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  headerTitulo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo:       { fontSize: font.xl, fontWeight: '800', color: colors.text },
  total:        { fontSize: font.sm, color: colors.textMuted, fontWeight: '600' },

  buscaWrap:    { flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, marginBottom: 6, backgroundColor: colors.card, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, ...(shadows.sm as object) },
  buscaIcon:    { marginRight: 8 },
  buscaInput:   { flex: 1, paddingVertical: 12, fontSize: font.md, color: colors.text },

  filtroRow:    { paddingHorizontal: 12, paddingVertical: 4, gap: 6 },
  chip:         { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.border, borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.card },
  chipAtivo:    { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTexto:    { fontSize: font.sm, color: colors.textSub, fontWeight: '600' },
  chipTextoAtivo: { color: 'white' },

  centro:       { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  vazio:        { color: colors.textMuted, textAlign: 'center', fontSize: font.base },

  card:         { backgroundColor: colors.card, borderRadius: radii.lg, padding: 14, gap: 10, ...(shadows.sm as object) },
  cardTopo:     { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  nomeProduto:  { fontSize: font.base, fontWeight: '700', color: colors.text },
  codigoRow:    { flexDirection: 'row', alignItems: 'center', gap: 3 },
  codigo:       { fontSize: 11, color: colors.textMuted },
  stBadge:      { borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 3 },
  stTexto:      { fontSize: 11, fontWeight: '700' },
  cardMeio:     { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  qtdNum:       { fontSize: 22, fontWeight: '800' },
  unidade:      { fontSize: font.base, color: colors.textSub, fontWeight: '600' },
  locRow:       { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 6 },
  loc:          { fontSize: 12, color: colors.textMuted },
  cardTags:     { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag:          { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: radii.sm, paddingHorizontal: 7, paddingVertical: 3 },
  tagTexto:     { fontSize: 11, fontWeight: '600' },
  cardAcoes:    { flexDirection: 'row', gap: 6, marginTop: 2 },
  btnAcao:      { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: radii.sm, paddingVertical: 8 },
  btnAcaoTexto: { fontSize: 12, fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard:    { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12, ...(shadows.lg as object) },
  modalHandle:  { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 4 },
  modalHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  modalTitulo:  { fontSize: font.lg, fontWeight: '800', color: colors.text },
  estoqueAtual: { fontSize: font.sm, color: colors.textSub, marginTop: 2 },
  closeBtn:     { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  tipoRow:      { flexDirection: 'row', gap: 8 },
  tipoBotao:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.border },
  tipoTexto:    { fontWeight: '700', color: colors.textSub, fontSize: font.sm },
  label:        { fontSize: font.sm, fontWeight: '600', color: colors.textSub },
  inputModal:   { borderWidth: 1.5, borderColor: colors.border, borderRadius: radii.md, padding: 12, fontSize: font.md, color: colors.text, backgroundColor: colors.bg },
  btnRegistrar: { borderRadius: radii.md, padding: 16, alignItems: 'center', marginTop: 4 },
  btnRegistrarTexto: { color: 'white', fontWeight: '800', fontSize: font.md },
})
