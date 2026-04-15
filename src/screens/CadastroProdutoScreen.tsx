import React, { useState, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator, Modal, Switch
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { supabase } from '../lib/supabase'
import { getCategorias, upsertProdutos, getProdutos } from '../lib/db'
import { Categoria, Produto } from '../types'

const UNIDADES = ['un', 'cx', 'pct', 'kg', 'g', 'L', 'mL', 'rolo', 'par', 'resma', 'frasco', 'ampola', 'blister']

const FORM_VAZIO = {
  nome: '',
  codigo_barras: '',
  unidade: 'un',
  quantidade_atual: '',
  quantidade_minima: '',
  categoria_id: '',
  descricao: '',
  localizacao: '',
  data_validade: '',
}

interface Props { online: boolean; onSalvo: () => void }

export default function CadastroProdutoScreen({ online, onSalvo }: Props) {
  const [permission, requestPermission] = useCameraPermissions()
  const [form, setForm] = useState({ ...FORM_VAZIO })
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [salvando, setSalvando] = useState(false)
  const [scanAtivo, setScanAtivo] = useState(false)
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<Produto[]>([])
  const [editando, setEditando] = useState<Produto | null>(null)
  const [aba, setAba] = useState<'novo' | 'editar'>('novo')
  const ultimoCodigo = useRef('')

  useEffect(() => { getCategorias().then(setCategorias) }, [])

  function set(campo: string, valor: string) {
    setForm(f => ({ ...f, [campo]: valor }))
  }

  function onBarcodeScanned({ data }: { data: string }) {
    if (data === ultimoCodigo.current) return
    ultimoCodigo.current = data
    setScanAtivo(false)
    set('codigo_barras', data)
    setTimeout(() => { ultimoCodigo.current = '' }, 3000)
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
      nome: p.nome,
      codigo_barras: p.codigo_barras || '',
      unidade: p.unidade,
      quantidade_atual: String(p.quantidade_atual),
      quantidade_minima: String(p.quantidade_minima),
      categoria_id: p.categoria_id || '',
      descricao: p.descricao || '',
      localizacao: p.localizacao || '',
      data_validade: p.data_validade || '',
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
      nome: form.nome.trim(),
      unidade: form.unidade,
      quantidade_atual: Number(form.quantidade_atual) || 0,
      quantidade_minima: Number(form.quantidade_minima) || 0,
      descricao: form.descricao.trim(),
      localizacao: form.localizacao.trim(),
      ativo: true,
    }
    if (form.codigo_barras.trim()) payload.codigo_barras = form.codigo_barras.trim()
    if (form.categoria_id) payload.categoria_id = form.categoria_id
    if (form.data_validade) payload.data_validade = form.data_validade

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

    // Atualiza local
    await upsertProdutos([resultado.data])
    setSalvando(false)
    onSalvo()

    Alert.alert(
      editando ? 'Atualizado!' : 'Cadastrado!',
      `${form.nome.trim()} ${editando ? 'atualizado' : 'cadastrado'} com sucesso.`,
      [{ text: 'OK', onPress: () => { novoFormulario() } }]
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
        }
      }
    ])
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Abas */}
      <View style={styles.abas}>
        <TouchableOpacity style={[styles.aba, aba === 'novo' && styles.abaAtiva]} onPress={() => { setAba('novo'); novoFormulario() }}>
          <Text style={[styles.abaTexto, aba === 'novo' && styles.abaTextoAtivo]}>＋ Novo produto</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.aba, aba === 'editar' && styles.abaAtiva]} onPress={() => setAba('editar')}>
          <Text style={[styles.abaTexto, aba === 'editar' && styles.abaTextoAtivo]}>✏️ Editar produto</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">

        {/* Busca para editar */}
        {aba === 'editar' && (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Buscar produto para editar</Text>
            <TextInput
              style={styles.input}
              value={busca}
              onChangeText={buscarParaEditar}
              placeholder="Nome ou código de barras..."
              clearButtonMode="while-editing"
            />
            {resultados.map(p => (
              <TouchableOpacity key={p.id} style={styles.resultadoItem} onPress={() => selecionarParaEditar(p)}>
                <Text style={styles.resultadoNome}>{p.nome}</Text>
                <Text style={styles.resultadoSub}>{p.quantidade_atual} {p.unidade} {p.codigo_barras ? `· ${p.codigo_barras}` : ''}</Text>
              </TouchableOpacity>
            ))}
            {editando && (
              <View style={[styles.editandoBadge]}>
                <Text style={styles.editandoTexto}>✏️ Editando: {editando.nome}</Text>
                <TouchableOpacity onPress={novoFormulario}><Text style={{ color: '#dc2626', fontSize: 12 }}>Cancelar</Text></TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Código de barras */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Código de barras</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              value={form.codigo_barras}
              onChangeText={v => set('codigo_barras', v)}
              placeholder="Opcional"
              keyboardType="numeric"
            />
            <TouchableOpacity
              style={styles.btnScan}
              onPress={() => {
                if (!permission?.granted) { requestPermission(); return }
                setScanAtivo(true)
              }}
            >
              <Text style={styles.btnScanTexto}>📷</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Nome */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Nome do produto *</Text>
          <TextInput
            style={styles.input}
            value={form.nome}
            onChangeText={v => set('nome', v)}
            placeholder="Ex: Álcool 70% 1L"
            autoCapitalize="words"
          />
        </View>

        {/* Unidade */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Unidade de medida</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {UNIDADES.map(u => (
              <TouchableOpacity
                key={u}
                style={[styles.chip, form.unidade === u && styles.chipAtivo]}
                onPress={() => set('unidade', u)}
              >
                <Text style={[styles.chipTexto, form.unidade === u && { color: 'white' }]}>{u}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Quantidades */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Quantidades</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.subLabel}>Qtd. atual</Text>
              <TextInput
                style={styles.input}
                value={form.quantidade_atual}
                onChangeText={v => set('quantidade_atual', v)}
                keyboardType="numeric"
                placeholder="0"
              />
            </View>
            <View style={{ width: 12 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.subLabel}>Qtd. mínima</Text>
              <TextInput
                style={styles.input}
                value={form.quantidade_minima}
                onChangeText={v => set('quantidade_minima', v)}
                keyboardType="numeric"
                placeholder="0"
              />
            </View>
          </View>
        </View>

        {/* Categoria */}
        {categorias.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Categoria</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.chip, !form.categoria_id && styles.chipAtivo]}
                onPress={() => set('categoria_id', '')}
              >
                <Text style={[styles.chipTexto, !form.categoria_id && { color: 'white' }]}>Nenhuma</Text>
              </TouchableOpacity>
              {categorias.map(c => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.chip, form.categoria_id === c.id && { backgroundColor: c.cor, borderColor: c.cor }]}
                  onPress={() => set('categoria_id', c.id)}
                >
                  <Text style={[styles.chipTexto, form.categoria_id === c.id && { color: 'white' }]}>{c.nome}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Localização e validade */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Localização no estoque</Text>
          <TextInput
            style={styles.input}
            value={form.localizacao}
            onChangeText={v => set('localizacao', v)}
            placeholder="Ex: Prateleira A, Armário 2..."
            autoCapitalize="sentences"
          />

          <Text style={[styles.sectionLabel, { marginTop: 8 }]}>Data de validade</Text>
          <TextInput
            style={styles.input}
            value={form.data_validade}
            onChangeText={v => set('data_validade', v)}
            placeholder="AAAA-MM-DD"
            keyboardType="numeric"
            maxLength={10}
          />
        </View>

        {/* Descrição */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Descrição / Observações</Text>
          <TextInput
            style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
            value={form.descricao}
            onChangeText={v => set('descricao', v)}
            placeholder="Informações adicionais..."
            multiline
            numberOfLines={3}
          />
        </View>

        {!online && (
          <View style={styles.avisoOffline}>
            <Text style={styles.avisoTexto}>⚠️ Sem internet — conecte-se para cadastrar produtos</Text>
          </View>
        )}

        {/* Botões */}
        <TouchableOpacity
          style={[styles.btnSalvar, (!online || salvando) && { opacity: 0.5 }]}
          onPress={salvar}
          disabled={!online || salvando}
        >
          {salvando
            ? <ActivityIndicator color="white" />
            : <Text style={styles.btnSalvarTexto}>
                {editando ? '💾 Salvar alterações' : '✅ Cadastrar produto'}
              </Text>}
        </TouchableOpacity>

        {editando && online && (
          <TouchableOpacity style={styles.btnInativar} onPress={inativar}>
            <Text style={styles.btnInativarTexto}>🗑 Inativar produto</Text>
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
            <View style={styles.cameraFrame} />
          </View>
          <TouchableOpacity style={styles.btnCancelarCamera} onPress={() => setScanAtivo(false)}>
            <Text style={{ color: 'white', fontWeight: '700', fontSize: 16 }}>✕ Cancelar</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  abas: { flexDirection: 'row', backgroundColor: 'white', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  aba: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  abaAtiva: { borderBottomWidth: 2, borderBottomColor: '#4f46e5' },
  abaTexto: { fontSize: 13, fontWeight: '600', color: '#94a3b8' },
  abaTextoAtivo: { color: '#4f46e5', fontWeight: '800' },
  card: { backgroundColor: 'white', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#f1f5f9', gap: 8 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#475569' },
  subLabel: { fontSize: 11, color: '#94a3b8', fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, fontSize: 15, backgroundColor: '#f8fafc' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnScan: { backgroundColor: '#1e293b', borderRadius: 10, padding: 12, alignItems: 'center', justifyContent: 'center' },
  btnScanTexto: { fontSize: 20 },
  chip: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7, marginRight: 6, backgroundColor: 'white' },
  chipAtivo: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  chipTexto: { fontSize: 13, color: '#475569', fontWeight: '600' },
  resultadoItem: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, gap: 2 },
  resultadoNome: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  resultadoSub: { fontSize: 12, color: '#64748b' },
  editandoBadge: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#eff6ff', borderRadius: 8, padding: 10 },
  editandoTexto: { fontSize: 13, color: '#2563eb', fontWeight: '600' },
  avisoOffline: { backgroundColor: '#fffbeb', borderRadius: 10, padding: 12 },
  avisoTexto: { color: '#92400e', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  btnSalvar: { backgroundColor: '#4f46e5', borderRadius: 14, padding: 16, alignItems: 'center' },
  btnSalvarTexto: { color: 'white', fontWeight: '800', fontSize: 16 },
  btnInativar: { borderWidth: 1, borderColor: '#fca5a5', borderRadius: 14, padding: 14, alignItems: 'center', backgroundColor: '#fef2f2' },
  btnInativarTexto: { color: '#dc2626', fontWeight: '700', fontSize: 14 },
  cameraOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  cameraFrame: { width: 260, height: 140, borderRadius: 12, borderWidth: 2, borderColor: '#25d366' },
  btnCancelarCamera: { position: 'absolute', bottom: 48, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 28, paddingVertical: 14, borderRadius: 28 },
})
