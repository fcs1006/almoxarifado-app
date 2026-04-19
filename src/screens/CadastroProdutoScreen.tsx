import React, { useState, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator, Modal,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../lib/supabase'
import { getCategorias, upsertProdutos, getProdutos, getProdutoPorCodigo } from '../lib/db'
import { Categoria, Produto } from '../types'
import { colors, radii, shadows, font } from '../theme'

const UNIDADES = ['un', 'cx', 'pct', 'kg', 'g', 'L', 'mL', 'rolo', 'par', 'resma', 'frasco', 'ampola', 'blister']

const FORM_VAZIO = {
  nome:              '',
  codigo_barras:     '',
  unidade:           'un',
  quantidade_atual:  '',
  quantidade_minima: '',
  categoria_id:      '',
  descricao:         '',
  localizacao:       '',
  data_validade:     '',
}

interface Props { online: boolean; onSalvo: () => void }

export default function CadastroProdutoScreen({ online, onSalvo }: Props) {
  const [permission, requestPermission] = useCameraPermissions()
  const [form, setForm]       = useState({ ...FORM_VAZIO })
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [salvando, setSalvando] = useState(false)
  const [scanAtivo, setScanAtivo] = useState(false)
  const [busca, setBusca]     = useState('')
  const [resultados, setResultados] = useState<Produto[]>([])
  const [editando, setEditando] = useState<Produto | null>(null)
  const [aba, setAba]         = useState<'novo' | 'editar'>('novo')
  const ultimoCodigo = useRef('')

  useEffect(() => { getCategorias().then(setCategorias) }, [])

  function set(campo: string, valor: string) {
    setForm(f => ({ ...f, [campo]: valor }))
  }

  async function onBarcodeScanned({ data }: { data: string }) {
    if (data === ultimoCodigo.current) return
    ultimoCodigo.current = data
    setScanAtivo(false)
    setTimeout(() => { ultimoCodigo.current = '' }, 3000)

    const existente = await getProdutoPorCodigo(data)
    if (existente) {
      setAba('editar')
      selecionarParaEditar(existente)
    } else {
      set('codigo_barras', data)
    }
  }

  async function buscarParaEditar(texto: string) {
    setBusca(texto)
    if (texto.length < 2) { setResultados([]); return }
    const lista = await getProdutos(texto)
    setResultados(lista.slice(0, 10))
  }

  function selecionarParaEditar(p: Produto) {
    setEditando(p)
    setForm({
      nome:              p.nome,
      codigo_barras:     p.codigo_barras || '',
      unidade:           p.unidade,
      quantidade_atual:  String(p.quantidade_atual),
      quantidade_minima: String(p.quantidade_minima),
      categoria_id:      p.categoria_id || '',
      descricao:         p.descricao || '',
      localizacao:       p.localizacao || '',
      data_validade:     p.data_validade || '',
    })
    setResultados([])
    setBusca(p.nome)
  }

  function novoFormulario() {
    setEditando(null)
    setForm({ ...FORM_VAZIO })
    setBusca('')
    setResultados([])
  }

  async function salvar() {
    if (!form.nome.trim()) { Alert.alert('Nome obrigatório'); return }
    if (!online) { Alert.alert('Sem internet', 'Cadastro de produtos requer conexão com o servidor.'); return }
    setSalvando(true)

    const payload: any = {
      nome:              form.nome.trim(),
      unidade:           form.unidade,
      quantidade_atual:  Number(form.quantidade_atual) || 0,
      quantidade_minima: Number(form.quantidade_minima) || 0,
      descricao:         form.descricao.trim(),
      localizacao:       form.localizacao.trim(),
      ativo:             true,
    }
    if (form.codigo_barras.trim()) payload.codigo_barras = form.codigo_barras.trim()
    if (form.categoria_id)         payload.categoria_id  = form.categoria_id
    if (form.data_validade)        payload.data_validade = form.data_validade

    let resultado
    if (editando) {
      const { data, error } = await supabase
        .from('produtos_estoque')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', editando.id)
        .select('*, categorias_estoque(id, nome, cor)')
        .single()
      resultado = { data, error }
    } else {
      const { data, error } = await supabase
        .from('produtos_estoque')
        .insert(payload)
        .select('*, categorias_estoque(id, nome, cor)')
        .single()
      resultado = { data, error }
    }

    if (resultado.error || !resultado.data) {
      Alert.alert('Erro', resultado.error?.message || 'Não foi possível salvar.')
      setSalvando(false)
      return
    }

    await upsertProdutos([resultado.data])
    setSalvando(false)
    onSalvo()

    Alert.alert(
      editando ? 'Atualizado!' : 'Cadastrado!',
      `${form.nome.trim()} ${editando ? 'atualizado' : 'cadastrado'} com sucesso.`,
      [{ text: 'OK', onPress: () => novoFormulario() }]
    )
  }

  async function inativar() {
    if (!editando || !online) return
    Alert.alert('Inativar produto', `Deseja inativar "${editando.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Inativar', style: 'destructive', onPress: async () => {
          await supabase.from('produtos_estoque').update({ ativo: false }).eq('id', editando.id)
          novoFormulario()
          onSalvo()
          Alert.alert('Inativado', 'Produto removido do estoque ativo.')
        },
      },
    ])
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Abas */}
      <View style={styles.abas}>
        {(['novo', 'editar'] as const).map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.aba, aba === tab && styles.abaAtiva]}
            onPress={() => { setAba(tab); if (tab === 'novo') novoFormulario() }}
            activeOpacity={0.7}
          >
            <Ionicons
              name={tab === 'novo' ? 'add-circle-outline' : 'create-outline'}
              size={16}
              color={aba === tab ? colors.primary : colors.textMuted}
            />
            <Text style={[styles.abaTexto, aba === tab && styles.abaTextoAtivo]}>
              {tab === 'novo' ? 'Novo produto' : 'Editar produto'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >

        {/* Busca para editar */}
        {aba === 'editar' && (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="search" size={16} color={colors.primary} />
              <Text style={styles.sectionLabel}>Buscar produto para editar</Text>
            </View>
            <View style={styles.inputWrapRow}>
              <Ionicons name="search-outline" size={16} color={colors.textMuted} style={{ marginRight: 8 }} />
              <TextInput
                style={styles.input}
                value={busca}
                onChangeText={buscarParaEditar}
                placeholder="Nome ou código de barras..."
                placeholderTextColor={colors.textMuted}
                clearButtonMode="while-editing"
              />
            </View>
            {resultados.map(p => (
              <TouchableOpacity key={p.id} style={styles.resultadoItem} onPress={() => selecionarParaEditar(p)} activeOpacity={0.7}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultadoNome}>{p.nome}</Text>
                  <Text style={styles.resultadoSub}>{p.quantidade_atual} {p.unidade}{p.codigo_barras ? ` · ${p.codigo_barras}` : ''}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
            {editando && (
              <View style={styles.editandoBadge}>
                <Ionicons name="create-outline" size={14} color={colors.primary} />
                <Text style={styles.editandoTexto} numberOfLines={1}>Editando: {editando.nome}</Text>
                <TouchableOpacity onPress={novoFormulario}>
                  <Ionicons name="close-circle" size={18} color={colors.danger} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Código de barras */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="barcode-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionLabel}>Código de barras</Text>
          </View>
          <View style={styles.rowGap}>
            <View style={[styles.inputWrapRow, { flex: 1 }]}>
              <Ionicons name="barcode-outline" size={16} color={colors.textMuted} style={{ marginRight: 8 }} />
              <TextInput
                style={styles.input}
                value={form.codigo_barras}
                onChangeText={v => set('codigo_barras', v)}
                placeholder="Opcional"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
              />
            </View>
            <TouchableOpacity
              style={styles.btnScan}
              onPress={() => {
                if (!permission?.granted) { requestPermission(); return }
                setScanAtivo(true)
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="camera" size={22} color="white" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Nome */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="cube-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionLabel}>Nome do produto *</Text>
          </View>
          <View style={styles.inputWrapRow}>
            <TextInput
              style={styles.input}
              value={form.nome}
              onChangeText={v => set('nome', v)}
              placeholder="Ex: Álcool 70% 1L"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
            />
          </View>
        </View>

        {/* Unidade */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="scale-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionLabel}>Unidade de medida</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {UNIDADES.map(u => (
              <TouchableOpacity
                key={u}
                style={[styles.chip, form.unidade === u && styles.chipAtivo]}
                onPress={() => set('unidade', u)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipTexto, form.unidade === u && { color: 'white' }]}>{u}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Quantidades */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="layers-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionLabel}>Quantidades</Text>
          </View>
          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <Text style={styles.subLabel}>Atual</Text>
              <View style={styles.inputWrapRow}>
                <TextInput
                  style={styles.input}
                  value={form.quantidade_atual}
                  onChangeText={v => set('quantidade_atual', v)}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.subLabel}>Mínima (alerta)</Text>
              <View style={styles.inputWrapRow}>
                <TextInput
                  style={styles.input}
                  value={form.quantidade_minima}
                  onChangeText={v => set('quantidade_minima', v)}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>
          </View>
        </View>

        {/* Categoria */}
        {categorias.length > 0 && (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="pricetag-outline" size={16} color={colors.primary} />
              <Text style={styles.sectionLabel}>Categoria</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.chip, !form.categoria_id && styles.chipAtivo]}
                onPress={() => set('categoria_id', '')}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipTexto, !form.categoria_id && { color: 'white' }]}>Nenhuma</Text>
              </TouchableOpacity>
              {categorias.map(c => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.chip, form.categoria_id === c.id && { backgroundColor: c.cor, borderColor: c.cor }]}
                  onPress={() => set('categoria_id', c.id)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.chipTexto, form.categoria_id === c.id && { color: 'white' }]}>{c.nome}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Localização e validade */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="location-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionLabel}>Localização no estoque</Text>
          </View>
          <View style={styles.inputWrapRow}>
            <Ionicons name="locate-outline" size={14} color={colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.input}
              value={form.localizacao}
              onChangeText={v => set('localizacao', v)}
              placeholder="Ex: Prateleira A, Armário 2..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="sentences"
            />
          </View>

          <View style={styles.sectionHeader}>
            <Ionicons name="calendar-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionLabel}>Data de validade</Text>
          </View>
          <View style={styles.inputWrapRow}>
            <Ionicons name="time-outline" size={14} color={colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.input}
              value={form.data_validade}
              onChangeText={v => set('data_validade', v)}
              placeholder="AAAA-MM-DD"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              maxLength={10}
            />
          </View>
        </View>

        {/* Descrição */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="document-text-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionLabel}>Descrição / Observações</Text>
          </View>
          <View style={[styles.inputWrapRow, { alignItems: 'flex-start', paddingTop: 10 }]}>
            <TextInput
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
              value={form.descricao}
              onChangeText={v => set('descricao', v)}
              placeholder="Informações adicionais..."
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={3}
            />
          </View>
        </View>

        {!online && (
          <View style={styles.avisoOffline}>
            <Ionicons name="wifi-outline" size={18} color="#92400e" />
            <Text style={styles.avisoTexto}>Sem internet — conecte-se para cadastrar produtos</Text>
          </View>
        )}

        {/* Botões */}
        <TouchableOpacity
          style={[styles.btnSalvar, (!online || salvando) && { opacity: 0.45 }]}
          onPress={salvar}
          disabled={!online || salvando}
          activeOpacity={0.8}
        >
          {salvando ? (
            <ActivityIndicator color="white" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name={editando ? 'save-outline' : 'checkmark-circle-outline'} size={20} color="white" />
              <Text style={styles.btnSalvarTexto}>
                {editando ? 'Salvar alterações' : 'Cadastrar produto'}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {editando && online && (
          <TouchableOpacity style={styles.btnInativar} onPress={inativar} activeOpacity={0.8}>
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={styles.btnInativarTexto}>Inativar produto</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Modal câmera */}
      <Modal visible={scanAtivo} animationType="slide">
        <View style={{ flex: 1 }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'code39', 'qr', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={onBarcodeScanned}
          />
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraFrame}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
            </View>
          </View>
          <TouchableOpacity style={styles.btnCancelarCamera} onPress={() => setScanAtivo(false)} activeOpacity={0.8}>
            <Ionicons name="close" size={20} color="white" />
            <Text style={styles.btnCancelarTexto}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const CORNER_SIZE  = 22
const CORNER_THICK = 3

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  abas:          { flexDirection: 'row', backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border },
  aba:           { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 13 },
  abaAtiva:      { borderBottomWidth: 2, borderBottomColor: colors.primary },
  abaTexto:      { fontSize: font.sm, fontWeight: '600', color: colors.textMuted },
  abaTextoAtivo: { color: colors.primary, fontWeight: '800' },

  card:         { backgroundColor: colors.card, borderRadius: radii.lg, padding: 16, gap: 12, ...(shadows.sm as object) },
  sectionHeader:{ flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionLabel: { fontSize: font.sm, fontWeight: '700', color: colors.textSub },
  subLabel:     { fontSize: font.xs, color: colors.textMuted, fontWeight: '600', marginBottom: 6 },

  inputWrapRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.bg, paddingHorizontal: 12 },
  input:        { flex: 1, paddingVertical: 12, fontSize: font.md, color: colors.text },
  rowGap:       { flexDirection: 'row', gap: 12 },

  btnScan:      { width: 52, height: 52, borderRadius: radii.md, backgroundColor: colors.dark, alignItems: 'center', justifyContent: 'center' },

  chip:         { borderWidth: 1, borderColor: colors.border, borderRadius: radii.full, paddingHorizontal: 14, paddingVertical: 7, marginRight: 6, backgroundColor: colors.card },
  chipAtivo:    { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTexto:    { fontSize: font.base, color: colors.textSub, fontWeight: '600' },

  resultadoItem:  { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, padding: 12 },
  resultadoNome:  { fontSize: font.base, fontWeight: '700', color: colors.text },
  resultadoSub:   { fontSize: font.sm, color: colors.textSub, marginTop: 1 },
  editandoBadge:  { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primaryLight, borderRadius: radii.sm, padding: 10 },
  editandoTexto:  { flex: 1, fontSize: font.sm, color: colors.primary, fontWeight: '600' },

  avisoOffline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.warningLight, borderRadius: radii.md, padding: 14 },
  avisoTexto:   { color: '#92400e', fontSize: font.sm, fontWeight: '600', flex: 1 },

  btnSalvar:     { backgroundColor: colors.primary, borderRadius: radii.lg, padding: 16, alignItems: 'center', ...(shadows.sm as object) },
  btnSalvarTexto:{ color: 'white', fontWeight: '800', fontSize: font.md },
  btnInativar:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: '#fca5a5', borderRadius: radii.lg, padding: 14, backgroundColor: colors.dangerLight },
  btnInativarTexto: { color: colors.danger, fontWeight: '700', fontSize: font.base },

  cameraOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  cameraFrame:   { width: 260, height: 160, position: 'relative' },
  corner:        { position: 'absolute', width: CORNER_SIZE, height: CORNER_SIZE, borderColor: colors.primary },
  cornerTL:      { top: 0, left: 0, borderTopWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK },
  cornerTR:      { top: 0, right: 0, borderTopWidth: CORNER_THICK, borderRightWidth: CORNER_THICK },
  cornerBL:      { bottom: 0, left: 0, borderBottomWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK },
  cornerBR:      { bottom: 0, right: 0, borderBottomWidth: CORNER_THICK, borderRightWidth: CORNER_THICK },
  btnCancelarCamera: { position: 'absolute', bottom: 48, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 28, paddingVertical: 14, borderRadius: 28 },
  btnCancelarTexto:  { color: 'white', fontWeight: '700', fontSize: font.md },
})
