import React, { useState, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView, Modal, Alert, ActivityIndicator, Vibration
} from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Produto } from '../types'
import { getProdutoPorCodigo, salvarMovimentacaoPendente, getConfig } from '../lib/db'
import { sincronizarPendentes } from '../lib/sync'

const DESTINOS = ['Abilio', 'Academia', 'Farmácia', 'Francisco', 'Laboratório', 'Secretaria', 'Urgência', 'Vigilancia', 'Outro setor']
const ORIGENS = ['Compra', 'Doação', 'Transferência interna', 'Devolução', 'Outro']

interface Props { online: boolean; onMovimento: () => void }

export default function ScannerScreen({ online, onMovimento }: Props) {
  const [permission, requestPermission] = useCameraPermissions()
  const [scanAtivo, setScanAtivo] = useState(false)
  const [codigoManual, setCodigoManual] = useState('')
  const [produto, setProduto] = useState<Produto | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [modal, setModal] = useState(false)
  const [tipo, setTipo] = useState<'saida' | 'entrada'>('saida')
  const [quantidade, setQuantidade] = useState('1')
  const [destino, setDestino] = useState('')
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [usuario, setUsuario] = useState('')
  const ultimoCodigo = useRef('')

  useEffect(() => {
    getConfig('usuario').then(u => setUsuario(u || 'App'))
  }, [])

  async function buscarProduto(codigo: string) {
    if (!codigo.trim()) return
    setBuscando(true)
    const p = await getProdutoPorCodigo(codigo.trim())
    setBuscando(false)
    if (p) {
      Vibration.vibrate(100)
      setProduto(p)
      setModal(true)
      setQuantidade('1')
      setDestino('')
      setMotivo('')
    } else {
      Alert.alert('Produto não encontrado', `Código: ${codigo}\n\nVerifique se o produto está cadastrado e sincronizado.`)
    }
  }

  function onBarcodeScanned({ data }: { data: string }) {
    if (data === ultimoCodigo.current) return
    ultimoCodigo.current = data
    setScanAtivo(false)
    setCodigoManual(data)
    buscarProduto(data)
    setTimeout(() => { ultimoCodigo.current = '' }, 3000)
  }

  async function registrar() {
    if (!produto) return
    const qtd = parseFloat(quantidade)
    if (!qtd || qtd <= 0) { Alert.alert('Quantidade inválida'); return }
    if (tipo === 'saida' && !destino) { Alert.alert('Informe o destino'); return }

    setSalvando(true)
    await salvarMovimentacaoPendente({
      produto_id: produto.id,
      tipo,
      quantidade: qtd,
      destino: tipo === 'saida' ? destino : '',
      motivo: tipo === 'entrada' ? motivo : destino,
      observacao: '',
      usuario_nome: usuario,
    })

    if (online) await sincronizarPendentes()
    setSalvando(false)
    setModal(false)
    setProduto(null)
    setCodigoManual('')
    onMovimento()
    Alert.alert('Registrado!', `${tipo === 'saida' ? 'Saída' : 'Entrada'} de ${qtd} ${produto.unidade} registrada${online ? ' e enviada.' : '.\n⚠️ Será sincronizada quando houver internet.'}`)
  }

  const statusEstoque = produto
    ? produto.quantidade_atual <= 0 ? { label: 'Zerado', cor: '#ef4444' }
    : produto.quantidade_atual <= produto.quantidade_minima ? { label: 'Crítico', cor: '#f59e0b' }
    : { label: 'OK', cor: '#10b981' }
    : null

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.titulo}>📦 Scanner</Text>

      {/* Câmera */}
      {scanAtivo ? (
        <View style={styles.cameraContainer}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'code39', 'qr', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={onBarcodeScanned}
          />
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraFrame} />
          </View>
          <TouchableOpacity style={styles.btnCancelarCamera} onPress={() => setScanAtivo(false)}>
            <Text style={{ color: 'white', fontWeight: '700' }}>✕ Cancelar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.scanArea}>
          {!permission?.granted ? (
            <TouchableOpacity style={styles.btnPrimario} onPress={requestPermission}>
              <Text style={styles.btnTexto}>🎥 Permitir câmera</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.btnScan} onPress={() => setScanAtivo(true)}>
              <Text style={styles.btnScanIcon}>📷</Text>
              <Text style={styles.btnScanTexto}>Escanear código de barras</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.ouLabel}>— ou insira manualmente —</Text>

          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Código de barras..."
              value={codigoManual}
              onChangeText={setCodigoManual}
              onSubmitEditing={() => buscarProduto(codigoManual)}
              keyboardType="numeric"
              returnKeyType="search"
            />
            <TouchableOpacity
              style={[styles.btnPrimario, { marginLeft: 8, paddingHorizontal: 20 }]}
              onPress={() => buscarProduto(codigoManual)}
              disabled={buscando}
            >
              {buscando
                ? <ActivityIndicator color="white" size="small" />
                : <Text style={styles.btnTexto}>Buscar</Text>}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Modal de movimentação */}
      <Modal visible={modal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitulo}>{produto?.nome}</Text>
              <TouchableOpacity onPress={() => { setModal(false); setProduto(null) }}>
                <Text style={{ fontSize: 20, color: '#94a3b8' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {produto && (
              <View style={styles.produtoInfo}>
                <View style={[styles.badge, { backgroundColor: statusEstoque?.cor + '22' }]}>
                  <Text style={[styles.badgeTexto, { color: statusEstoque?.cor }]}>
                    {statusEstoque?.label}
                  </Text>
                </View>
                <Text style={styles.estoqueTexto}>
                  Estoque: <Text style={{ fontWeight: '700' }}>{produto.quantidade_atual} {produto.unidade}</Text>
                </Text>
                {produto.localizacao ? <Text style={styles.locTexto}>📍 {produto.localizacao}</Text> : null}
              </View>
            )}

            {/* Tipo */}
            <View style={styles.tipoRow}>
              <TouchableOpacity
                style={[styles.tipoBotao, tipo === 'saida' && styles.tipoSaidaAtivo]}
                onPress={() => setTipo('saida')}
              >
                <Text style={[styles.tipoTexto, tipo === 'saida' && { color: 'white' }]}>▼ Saída</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tipoBotao, tipo === 'entrada' && styles.tipoEntradaAtivo]}
                onPress={() => setTipo('entrada')}
              >
                <Text style={[styles.tipoTexto, tipo === 'entrada' && { color: 'white' }]}>▲ Entrada</Text>
              </TouchableOpacity>
            </View>

            {/* Quantidade */}
            <Text style={styles.label}>Quantidade</Text>
            <TextInput
              style={styles.input}
              value={quantidade}
              onChangeText={setQuantidade}
              keyboardType="numeric"
              placeholder="1"
            />

            {/* Destino / Motivo */}
            {tipo === 'saida' ? (
              <>
                <Text style={styles.label}>Destino *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  {DESTINOS.map(d => (
                    <TouchableOpacity
                      key={d}
                      style={[styles.chipBtn, destino === d && styles.chipAtivo]}
                      onPress={() => setDestino(d)}
                    >
                      <Text style={[styles.chipTexto, destino === d && { color: 'white' }]}>{d}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            ) : (
              <>
                <Text style={styles.label}>Origem</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  {ORIGENS.map(o => (
                    <TouchableOpacity
                      key={o}
                      style={[styles.chipBtn, motivo === o && styles.chipAtivo]}
                      onPress={() => setMotivo(o)}
                    >
                      <Text style={[styles.chipTexto, motivo === o && { color: 'white' }]}>{o}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            <TouchableOpacity
              style={[styles.btnRegistrar, salvando && { opacity: 0.6 }]}
              onPress={registrar}
              disabled={salvando}
            >
              {salvando
                ? <ActivityIndicator color="white" />
                : <Text style={styles.btnRegistrarTexto}>
                    {tipo === 'saida' ? '▼ Registrar Saída' : '▲ Registrar Entrada'}
                  </Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  titulo: { fontSize: 20, fontWeight: '800', color: '#0f172a', padding: 20, paddingBottom: 12 },
  scanArea: { padding: 20, gap: 12 },
  cameraContainer: { flex: 1, position: 'relative' },
  camera: { flex: 1 },
  cameraOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  cameraFrame: { width: 260, height: 160, borderRadius: 12, borderWidth: 2, borderColor: '#25d366', backgroundColor: 'transparent' },
  btnCancelarCamera: { position: 'absolute', bottom: 32, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24 },
  btnScan: { backgroundColor: '#1e293b', borderRadius: 16, padding: 28, alignItems: 'center', gap: 8 },
  btnScanIcon: { fontSize: 48 },
  btnScanTexto: { color: 'white', fontSize: 16, fontWeight: '700' },
  ouLabel: { textAlign: 'center', color: '#94a3b8', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center' },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, fontSize: 15, backgroundColor: 'white', marginBottom: 4 },
  btnPrimario: { backgroundColor: '#4f46e5', borderRadius: 10, padding: 12, alignItems: 'center' },
  btnTexto: { color: 'white', fontWeight: '700', fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: 'white', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitulo: { fontSize: 16, fontWeight: '800', color: '#0f172a', flex: 1 },
  produtoInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' },
  badge: { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3 },
  badgeTexto: { fontSize: 12, fontWeight: '700' },
  estoqueTexto: { fontSize: 14, color: '#475569' },
  locTexto: { fontSize: 12, color: '#94a3b8' },
  tipoRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tipoBotao: { flex: 1, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center' },
  tipoSaidaAtivo: { backgroundColor: '#ef4444', borderColor: '#ef4444' },
  tipoEntradaAtivo: { backgroundColor: '#10b981', borderColor: '#10b981' },
  tipoTexto: { fontWeight: '700', color: '#475569' },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 4, marginTop: 4 },
  chipBtn: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7, marginRight: 6, backgroundColor: 'white' },
  chipAtivo: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  chipTexto: { fontSize: 13, color: '#475569', fontWeight: '600' },
  btnRegistrar: { backgroundColor: '#4f46e5', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 12 },
  btnRegistrarTexto: { color: 'white', fontWeight: '800', fontSize: 16 },
})
