import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  RefreshControl, Modal, ScrollView, Alert, ActivityIndicator
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { supabase } from '../lib/supabase'
import { getProdutos, getCategorias, upsertProdutos } from '../lib/db'
import { salvarMovimentacaoPendente } from '../lib/db'
import { sincronizarPendentes } from '../lib/sync'
import { Produto, Categoria } from '../types'

const DESTINOS = ['Abilio', 'Academia', 'Farmácia', 'Francisco', 'Laboratório', 'Secretaria', 'Urgência', 'Vigilancia', 'Outro setor']
const ORIGENS  = ['Compra', 'Doação', 'Transferência interna', 'Devolução', 'Outro']

function diasParaVencer(data: string | null) {
  if (!data) return null
  const hoje = new Date(); hoje.setHours(0,0,0,0)
  return Math.floor((new Date(data + 'T00:00:00').getTime() - hoje.getTime()) / 86400000)
}

function statusEstoque(p: Produto) {
  if (p.quantidade_atual <= 0)                return { label: 'Zerado',  cor: '#ef4444', bg: '#fef2f2' }
  if (p.quantidade_atual <= p.quantidade_minima) return { label: 'Crítico', cor: '#f59e0b', bg: '#fffbeb' }
  return { label: 'OK', cor: '#10b981', bg: '#f0fdf4' }
}

interface Props { online: boolean; refresh: number; onMovimento: () => void; usuario: any }

export default function ProdutosScreen({ online, refresh, onMovimento, usuario }: Props) {
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [busca, setBusca] = useState('')
  const [filtroCat, setFiltroCat] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('') // '' | 'critico' | 'zerado' | 'vencendo'
  const [carregando, setCarregando] = useState(true)
  const [recarregando, setRecarregando] = useState(false)

  // Modal movimentação
  const [modalMov, setModalMov] = useState(false)
  const [produtoSel, setProdutoSel] = useState<Produto | null>(null)
  const [tipoMov, setTipoMov] = useState<'entrada' | 'saida' | 'ajuste'>('saida')
  const [qtdMov, setQtdMov] = useState('1')
  const [destinoMov, setDestinoMov] = useState('')
  const [motivoMov, setMotivoMov] = useState('')
  const [salvandoMov, setSalvandoMov] = useState(false)

  const carregar = useCallback(async (b = busca) => {
    let lista = await getProdutos(b)
    if (filtroCat) lista = lista.filter(p => p.categoria_id === filtroCat)
    if (filtroStatus === 'critico') lista = lista.filter(p => p.quantidade_atual > 0 && p.quantidade_atual <= p.quantidade_minima)
    if (filtroStatus === 'zerado')  lista = lista.filter(p => p.quantidade_atual <= 0)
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
    Alert.alert('Registrado!', `${tipoMov === 'entrada' ? 'Entrada' : tipoMov === 'saida' ? 'Saída' : 'Ajuste'} de ${qtd} ${produtoSel.unidade} registrado${online ? '.' : '.\n⚠️ Será sincronizado quando houver internet.'}`)
  }

  async function inativar(p: Produto) {
    if (!online) { Alert.alert('Sem internet', 'Necessário para inativar.'); return }
    Alert.alert('Inativar', `Deseja inativar "${p.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Inativar', style: 'destructive', onPress: async () => {
        await supabase.from('produtos_estoque').update({ ativo: false }).eq('id', p.id)
        await upsertProdutos([{ ...p, ativo: false }])
        onMovimento()
      }}
    ])
  }

  function ProdutoCard({ item }: { item: Produto }) {
    const st = statusEstoque(item)
    const dias = diasParaVencer(item.data_validade)
    return (
      <View style={styles.card}>
        <View style={styles.cardTopo}>
          <View style={{ flex: 1 }}>
            <Text style={styles.nomeProduto} numberOfLines={2}>{item.nome}</Text>
            {item.codigo_barras && <Text style={styles.codigo}>{item.codigo_barras}</Text>}
          </View>
          <View style={[styles.stBadge, { backgroundColor: st.bg }]}>
            <Text style={[styles.stTexto, { color: st.cor }]}>{st.label}</Text>
          </View>
        </View>

        <View style={styles.cardMeio}>
          <Text style={[styles.qtdNum, { color: item.quantidade_atual <= 0 ? '#ef4444' : item.quantidade_atual <= item.quantidade_minima ? '#f59e0b' : '#0f172a' }]}>
            {item.quantidade_atual}
          </Text>
          <Text style={styles.unidade}> {item.unidade}</Text>
          {item.localizacao ? <Text style={styles.loc}>· 📍 {item.localizacao}</Text> : null}
        </View>

        <View style={styles.cardTags}>
          {item.categorias_estoque && (
            <View style={[styles.tag, { backgroundColor: (item.categorias_estoque.cor || '#6b7280') + '22' }]}>
              <Text style={[styles.tagTexto, { color: item.categorias_estoque.cor || '#6b7280' }]}>{item.categorias_estoque.nome}</Text>
            </View>
          )}
          {dias !== null && dias <= 30 && (
            <View style={[styles.tag, { backgroundColor: dias < 0 ? '#fef2f2' : '#fffbeb' }]}>
              <Text style={[styles.tagTexto, { color: dias < 0 ? '#dc2626' : '#f59e0b' }]}>
                {dias < 0 ? 'Vencido' : `Vence em ${dias}d`}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.cardAcoes}>
          <TouchableOpacity style={[styles.btnAcao, { backgroundColor: '#fef2f2' }]} onPress={() => abrirMov(item, 'saida')}>
            <Text style={[styles.btnAcaoTexto, { color: '#ef4444' }]}>▼ Saída</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.btnAcao, { backgroundColor: '#f0fdf4' }]} onPress={() => abrirMov(item, 'entrada')}>
            <Text style={[styles.btnAcaoTexto, { color: '#10b981' }]}>▲ Entrada</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.btnAcao, { backgroundColor: '#fffbeb' }]} onPress={() => abrirMov(item, 'ajuste')}>
            <Text style={[styles.btnAcaoTexto, { color: '#f59e0b' }]}>⟳</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.btnAcao, { backgroundColor: '#f1f5f9' }]} onPress={() => inativar(item)}>
            <Text style={[styles.btnAcaoTexto, { color: '#64748b' }]}>🗑</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.titulo}>📋 Produtos</Text>

      {/* Busca */}
      <View style={styles.buscaRow}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          placeholder="🔍 Buscar..."
          value={busca}
          onChangeText={setBusca}
          clearButtonMode="while-editing"
        />
      </View>

      {/* Filtro por categoria */}
      {categorias.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtroRow}>
          <TouchableOpacity style={[styles.chip, !filtroCat && styles.chipAtivo]} onPress={() => setFiltroCat('')}>
            <Text style={[styles.chipTexto, !filtroCat && { color: 'white' }]}>Todas</Text>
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

      {/* Filtro por status */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtroRow}>
        {[
          { id: '',         label: 'Todos' },
          { id: 'critico',  label: '⚠️ Crítico' },
          { id: 'zerado',   label: '❌ Zerado' },
          { id: 'vencendo', label: '⏰ Vencendo' },
        ].map(f => (
          <TouchableOpacity
            key={f.id}
            style={[styles.chip, filtroStatus === f.id && styles.chipAtivo]}
            onPress={() => setFiltroStatus(f.id)}
          >
            <Text style={[styles.chipTexto, filtroStatus === f.id && { color: 'white' }]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.total}>{produtos.length} produto{produtos.length !== 1 ? 's' : ''}</Text>

      {carregando ? (
        <View style={styles.centro}><ActivityIndicator size="large" color="#4f46e5" /></View>
      ) : (
        <FlatList
          data={produtos}
          keyExtractor={p => p.id}
          renderItem={({ item }) => <ProdutoCard item={item} />}
          contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={recarregando} onRefresh={() => { setRecarregando(true); carregar() }} colors={['#4f46e5']} />}
          ListEmptyComponent={
            <View style={styles.centro}>
              <Text style={{ fontSize: 40 }}>📦</Text>
              <Text style={styles.vazio}>{busca ? 'Nenhum produto encontrado' : 'Sem produtos. Faça uma sincronização.'}</Text>
            </View>
          }
        />
      )}

      {/* Modal movimentação */}
      <Modal visible={modalMov} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitulo}>{produtoSel?.nome}</Text>
              <TouchableOpacity onPress={() => setModalMov(false)}>
                <Text style={{ fontSize: 20, color: '#94a3b8' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {produtoSel && (
              <Text style={styles.estoqueAtual}>
                Estoque atual: <Text style={{ fontWeight: '800' }}>{produtoSel.quantidade_atual} {produtoSel.unidade}</Text>
              </Text>
            )}

            {/* Tipo */}
            <View style={styles.tipoRow}>
              {(['saida', 'entrada', 'ajuste'] as const).map(t => {
                const cfg = { saida: { bg: '#ef4444', label: '▼ Saída' }, entrada: { bg: '#10b981', label: '▲ Entrada' }, ajuste: { bg: '#f59e0b', label: '⟳ Ajuste' } }
                return (
                  <TouchableOpacity key={t} style={[styles.tipoBotao, tipoMov === t && { backgroundColor: cfg[t].bg, borderColor: cfg[t].bg }]} onPress={() => setTipoMov(t)}>
                    <Text style={[styles.tipoTexto, tipoMov === t && { color: 'white' }]}>{cfg[t].label}</Text>
                  </TouchableOpacity>
                )
              })}
            </View>

            <Text style={styles.label}>Quantidade</Text>
            <TextInput style={styles.inputModal} value={qtdMov} onChangeText={setQtdMov} keyboardType="numeric" placeholder="1" />

            {tipoMov === 'saida' && (
              <>
                <Text style={styles.label}>Destino *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  {DESTINOS.map(d => (
                    <TouchableOpacity key={d} style={[styles.chip, destinoMov === d && styles.chipAtivo]} onPress={() => setDestinoMov(d)}>
                      <Text style={[styles.chipTexto, destinoMov === d && { color: 'white' }]}>{d}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            {tipoMov !== 'saida' && (
              <>
                <Text style={styles.label}>{tipoMov === 'entrada' ? 'Origem' : 'Motivo'}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  {ORIGENS.map(o => (
                    <TouchableOpacity key={o} style={[styles.chip, motivoMov === o && styles.chipAtivo]} onPress={() => setMotivoMov(o)}>
                      <Text style={[styles.chipTexto, motivoMov === o && { color: 'white' }]}>{o}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            <TouchableOpacity style={[styles.btnRegistrar, salvandoMov && { opacity: 0.6 }]} onPress={registrarMov} disabled={salvandoMov}>
              {salvandoMov ? <ActivityIndicator color="white" /> : <Text style={styles.btnRegistrarTexto}>Confirmar</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  titulo: { fontSize: 20, fontWeight: '800', color: '#0f172a', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  buscaRow: { flexDirection: 'row', paddingHorizontal: 12, gap: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 12, fontSize: 15, backgroundColor: 'white' },
  filtroRow: { paddingHorizontal: 12, paddingVertical: 6, gap: 6 },
  chip: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'white' },
  chipAtivo: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  chipTexto: { fontSize: 12, color: '#475569', fontWeight: '600' },
  total: { paddingHorizontal: 16, fontSize: 12, color: '#94a3b8', fontWeight: '600', marginBottom: 2 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 8 },
  vazio: { color: '#94a3b8', textAlign: 'center', fontSize: 14 },
  card: { backgroundColor: 'white', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#f1f5f9', gap: 8, elevation: 1 },
  cardTopo: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  nomeProduto: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  codigo: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  stBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  stTexto: { fontSize: 11, fontWeight: '700' },
  cardMeio: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  qtdNum: { fontSize: 22, fontWeight: '800' },
  unidade: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  loc: { fontSize: 12, color: '#94a3b8' },
  cardTags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: { borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2 },
  tagTexto: { fontSize: 11, fontWeight: '600' },
  cardAcoes: { flexDirection: 'row', gap: 6, marginTop: 4 },
  btnAcao: { flex: 1, borderRadius: 8, padding: 8, alignItems: 'center' },
  btnAcaoTexto: { fontSize: 12, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: 'white', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 8 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  modalTitulo: { fontSize: 16, fontWeight: '800', color: '#0f172a', flex: 1 },
  estoqueAtual: { fontSize: 13, color: '#64748b' },
  tipoRow: { flexDirection: 'row', gap: 6 },
  tipoBotao: { flex: 1, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center' },
  tipoTexto: { fontWeight: '700', color: '#475569', fontSize: 13 },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 4 },
  inputModal: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, fontSize: 15 },
  btnRegistrar: { backgroundColor: '#4f46e5', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  btnRegistrarTexto: { color: 'white', fontWeight: '800', fontSize: 16 },
})
