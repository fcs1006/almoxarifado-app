import React, { useState, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView, Modal, Alert, ActivityIndicator, Vibration,
} from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { Produto } from '../types'
import { getProdutoPorCodigo, salvarMovimentacaoPendente, getConfig } from '../lib/db'
import { sincronizarPendentes } from '../lib/sync'
import { colors, radii, shadows, font } from '../theme'

const DESTINOS = ['Abilio', 'Academia', 'Farmácia', 'Francisco', 'Laboratório', 'Secretaria', 'Urgência', 'Vigilancia', 'Outro setor']
const ORIGENS  = ['Compra', 'Doação', 'Transferência interna', 'Devolução', 'Outro']

interface Props { online: boolean; onMovimento: () => void }

export default function ScannerScreen({ online, onMovimento }: Props) {
  const [permission, requestPermission] = useCameraPermissions()
  const [scanAtivo, setScanAtivo]       = useState(false)
  const [codigoManual, setCodigoManual] = useState('')
  const [produto, setProduto]           = useState<Produto | null>(null)
  const [buscando, setBuscando]         = useState(false)
  const [modal, setModal]               = useState(false)
  const [tipo, setTipo]                 = useState<'saida' | 'entrada'>('saida')
  const [quantidade, setQuantidade]     = useState('1')
  const [destino, setDestino]           = useState('')
  const [motivo, setMotivo]             = useState('')
  const [salvando, setSalvando]         = useState(false)
  const [usuario, setUsuario]           = useState('')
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
    Alert.alert(
      'Registrado!',
      `${tipo === 'saida' ? 'Saída' : 'Entrada'} de ${qtd} ${produto.unidade} registrada${online ? ' e enviada.' : '.\n⚠️ Será sincronizada quando houver internet.'}`
    )
  }

  const statusEstoque = produto
    ? produto.quantidade_atual <= 0
      ? { label: 'Zerado',  cor: colors.danger,  bg: colors.dangerLight  }
      : produto.quantidade_atual <= produto.quantidade_minima
        ? { label: 'Crítico', cor: colors.warning, bg: colors.warningLight }
        : { label: 'OK',      cor: colors.success, bg: colors.successLight }
    : null

  return (
    <SafeAreaView style={styles.container}>

      {/* Câmera */}
      {scanAtivo ? (
        <View style={styles.cameraContainer}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'code128', 'code39', 'qr', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={onBarcodeScanned}
          />
          {/* Overlay */}
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraTopDark} />
            <View style={styles.cameraMiddle}>
              <View style={styles.cameraSideDark} />
              <View style={styles.cameraFrame}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </View>
              <View style={styles.cameraSideDark} />
            </View>
            <View style={styles.cameraBottomDark}>
              <Text style={styles.cameraHint}>Aponte para o código de barras</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.btnCancelarCamera} onPress={() => setScanAtivo(false)} activeOpacity={0.8}>
            <Ionicons name="close" size={20} color="white" />
            <Text style={styles.btnCancelarTexto}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scanArea} keyboardShouldPersistTaps="handled">
          {/* Título */}
          <View style={styles.headerTitulo}>
            <Ionicons name="scan" size={22} color={colors.primary} />
            <Text style={styles.titulo}>Scanner</Text>
          </View>

          {/* Botão câmera */}
          {!permission?.granted ? (
            <TouchableOpacity style={styles.btnPermissao} onPress={requestPermission} activeOpacity={0.8}>
              <Ionicons name="camera" size={28} color={colors.primary} />
              <Text style={styles.btnPermissaoTexto}>Permitir acesso à câmera</Text>
              <Text style={styles.btnPermissaoSub}>Necessário para escanear códigos</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.btnScan} onPress={() => setScanAtivo(true)} activeOpacity={0.9}>
              <View style={styles.btnScanCircle}>
                <Ionicons name="scan" size={52} color="white" />
              </View>
              <Text style={styles.btnScanTexto}>Escanear código de barras</Text>
              <Text style={styles.btnScanSub}>Toque para abrir a câmera</Text>
            </TouchableOpacity>
          )}

          {/* Divisor */}
          <View style={styles.divisor}>
            <View style={styles.divisorLinha} />
            <Text style={styles.divisorTexto}>ou insira manualmente</Text>
            <View style={styles.divisorLinha} />
          </View>

          {/* Entrada manual */}
          <View style={styles.manualWrap}>
            <View style={styles.manualInput}>
              <Ionicons name="barcode-outline" size={18} color={colors.textMuted} style={{ marginRight: 8 }} />
              <TextInput
                style={styles.input}
                placeholder="Código de barras..."
                placeholderTextColor={colors.textMuted}
                value={codigoManual}
                onChangeText={setCodigoManual}
                onSubmitEditing={() => buscarProduto(codigoManual)}
                keyboardType="numeric"
                returnKeyType="search"
              />
            </View>
            <TouchableOpacity
              style={[styles.btnBuscar, buscando && { opacity: 0.6 }]}
              onPress={() => buscarProduto(codigoManual)}
              disabled={buscando}
              activeOpacity={0.8}
            >
              {buscando
                ? <ActivityIndicator color="white" size="small" />
                : <Ionicons name="search" size={20} color="white" />
              }
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* Modal de movimentação */}
      <Modal visible={modal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitulo} numberOfLines={2}>{produto?.nome}</Text>
                {produto && statusEstoque && (
                  <View style={styles.produtoInfo}>
                    <View style={[styles.statusBadge, { backgroundColor: statusEstoque.bg }]}>
                      <Text style={[styles.statusTexto, { color: statusEstoque.cor }]}>{statusEstoque.label}</Text>
                    </View>
                    <Text style={styles.estoqueTexto}>
                      {produto.quantidade_atual} <Text style={{ fontWeight: '700' }}>{produto.unidade}</Text>
                    </Text>
                    {produto.localizacao ? (
                      <View style={styles.locRow}>
                        <Ionicons name="location-outline" size={12} color={colors.textMuted} />
                        <Text style={styles.locTexto}>{produto.localizacao}</Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={() => { setModal(false); setProduto(null) }}>
                <Ionicons name="close" size={20} color={colors.textSub} />
              </TouchableOpacity>
            </View>

            {/* Tipo */}
            <View style={styles.tipoRow}>
              <TouchableOpacity
                style={[styles.tipoBotao, tipo === 'saida' && { backgroundColor: colors.danger, borderColor: colors.danger }]}
                onPress={() => setTipo('saida')}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-down-circle" size={16} color={tipo === 'saida' ? 'white' : colors.textSub} />
                <Text style={[styles.tipoTexto, tipo === 'saida' && { color: 'white' }]}>Saída</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tipoBotao, tipo === 'entrada' && { backgroundColor: colors.success, borderColor: colors.success }]}
                onPress={() => setTipo('entrada')}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-up-circle" size={16} color={tipo === 'entrada' ? 'white' : colors.textSub} />
                <Text style={[styles.tipoTexto, tipo === 'entrada' && { color: 'white' }]}>Entrada</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Quantidade</Text>
            <TextInput
              style={styles.inputModal}
              value={quantidade}
              onChangeText={setQuantidade}
              keyboardType="numeric"
              placeholder="1"
              placeholderTextColor={colors.textMuted}
            />

            {tipo === 'saida' ? (
              <>
                <Text style={styles.label}>Destino *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                  {DESTINOS.map(d => (
                    <TouchableOpacity
                      key={d}
                      style={[styles.chip, destino === d && styles.chipAtivo]}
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
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                  {ORIGENS.map(o => (
                    <TouchableOpacity
                      key={o}
                      style={[styles.chip, motivo === o && styles.chipAtivo]}
                      onPress={() => setMotivo(o)}
                    >
                      <Text style={[styles.chipTexto, motivo === o && { color: 'white' }]}>{o}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            <TouchableOpacity
              style={[styles.btnRegistrar, { backgroundColor: tipo === 'saida' ? colors.danger : colors.success }, salvando && { opacity: 0.6 }]}
              onPress={registrar}
              disabled={salvando}
              activeOpacity={0.8}
            >
              {salvando ? (
                <ActivityIndicator color="white" />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name={tipo === 'saida' ? 'arrow-down-circle' : 'arrow-up-circle'} size={18} color="white" />
                  <Text style={styles.btnRegistrarTexto}>
                    Registrar {tipo === 'saida' ? 'Saída' : 'Entrada'}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const CORNER_SIZE = 22
const CORNER_THICK = 3

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: colors.bg },
  scanArea:        { padding: 20, gap: 24, flexGrow: 1 },

  headerTitulo:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo:          { fontSize: font.xl, fontWeight: '800', color: colors.text },

  btnPermissao:    { backgroundColor: colors.card, borderRadius: radii.xl, padding: 32, alignItems: 'center', gap: 10, ...(shadows.sm as object) },
  btnPermissaoTexto: { fontSize: font.lg, fontWeight: '700', color: colors.text },
  btnPermissaoSub: { fontSize: font.sm, color: colors.textMuted },

  btnScan:         { backgroundColor: colors.dark, borderRadius: radii.xl, padding: 32, alignItems: 'center', gap: 16, ...(shadows.md as object) },
  btnScanCircle:   { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...(shadows.md as object) },
  btnScanTexto:    { color: 'white', fontSize: font.lg, fontWeight: '700' },
  btnScanSub:      { color: 'rgba(255,255,255,0.55)', fontSize: font.sm },

  divisor:         { flexDirection: 'row', alignItems: 'center', gap: 12 },
  divisorLinha:    { flex: 1, height: 1, backgroundColor: colors.border },
  divisorTexto:    { fontSize: font.sm, color: colors.textMuted, fontWeight: '600' },

  manualWrap:      { flexDirection: 'row', gap: 8 },
  manualInput:     { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, ...(shadows.sm as object) },
  input:           { flex: 1, paddingVertical: 13, fontSize: font.md, color: colors.text },
  btnBuscar:       { width: 52, height: 52, borderRadius: radii.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...(shadows.sm as object) },

  /* Câmera */
  cameraContainer: { flex: 1 },
  camera:          { flex: 1 },
  cameraOverlay:   { ...StyleSheet.absoluteFillObject },
  cameraTopDark:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  cameraMiddle:    { flexDirection: 'row', height: 180 },
  cameraSideDark:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  cameraFrame:     { width: 260, position: 'relative' },
  cameraBottomDark:{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', paddingTop: 20 },
  cameraHint:      { color: 'rgba(255,255,255,0.8)', fontSize: font.sm, fontWeight: '600' },

  corner:          { position: 'absolute', width: CORNER_SIZE, height: CORNER_SIZE, borderColor: colors.primary },
  cornerTL:        { top: 0, left: 0, borderTopWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK },
  cornerTR:        { top: 0, right: 0, borderTopWidth: CORNER_THICK, borderRightWidth: CORNER_THICK },
  cornerBL:        { bottom: 0, left: 0, borderBottomWidth: CORNER_THICK, borderLeftWidth: CORNER_THICK },
  cornerBR:        { bottom: 0, right: 0, borderBottomWidth: CORNER_THICK, borderRightWidth: CORNER_THICK },

  btnCancelarCamera: { position: 'absolute', bottom: 40, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 28 },
  btnCancelarTexto:  { color: 'white', fontWeight: '700', fontSize: font.md },

  /* Modal */
  modalOverlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard:       { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12, ...(shadows.lg as object) },
  modalHandle:     { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 4 },
  modalHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  modalTitulo:     { fontSize: font.lg, fontWeight: '800', color: colors.text },
  produtoInfo:     { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  statusBadge:     { borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 3 },
  statusTexto:     { fontSize: 12, fontWeight: '700' },
  estoqueTexto:    { fontSize: font.base, color: colors.textSub },
  locRow:          { flexDirection: 'row', alignItems: 'center', gap: 2 },
  locTexto:        { fontSize: 12, color: colors.textMuted },
  closeBtn:        { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  tipoRow:         { flexDirection: 'row', gap: 10 },
  tipoBotao:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.border },
  tipoTexto:       { fontWeight: '700', color: colors.textSub, fontSize: font.base },
  label:           { fontSize: font.sm, fontWeight: '600', color: colors.textSub },
  inputModal:      { borderWidth: 1.5, borderColor: colors.border, borderRadius: radii.md, padding: 12, fontSize: font.md, color: colors.text, backgroundColor: colors.bg },
  chip:            { borderWidth: 1, borderColor: colors.border, borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: 7, marginRight: 6, backgroundColor: colors.card },
  chipAtivo:       { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTexto:       { fontSize: font.base, color: colors.textSub, fontWeight: '600' },
  btnRegistrar:    { borderRadius: radii.md, padding: 16, alignItems: 'center', marginTop: 4 },
  btnRegistrarTexto: { color: 'white', fontWeight: '800', fontSize: font.md },
})
