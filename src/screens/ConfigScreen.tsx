import React, { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  Alert, ScrollView, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { getConfig, setConfig, contarPendentes } from '../lib/db'
import { sincronizarTudo } from '../lib/sync'
import { colors, radii, shadows, font } from '../theme'

interface Props {
  online:    boolean
  pendentes: number
  ultimoSync: string | null
  onSync:    () => void
  usuario:   any
  onSair:    () => void
}

export default function ConfigScreen({ online, pendentes, ultimoSync, onSync, usuario, onSair }: Props) {
  const [nomeExibicao, setNomeExibicao] = useState('')
  const [salvando, setSalvando]         = useState(false)
  const [sincronizando, setSincronizando] = useState(false)

  useEffect(() => {
    getConfig('usuario').then(u => setNomeExibicao(u || ''))
  }, [])

  async function salvarUsuario() {
    if (!nomeExibicao.trim()) { Alert.alert('Informe seu nome'); return }
    setSalvando(true)
    await setConfig('usuario', nomeExibicao.trim())
    setSalvando(false)
    Alert.alert('Salvo!', 'Nome registrado com sucesso.')
  }

  async function sincronizar() {
    if (!online) { Alert.alert('Sem internet', 'Conecte-se à internet para sincronizar.'); return }
    setSincronizando(true)
    const res = await sincronizarTudo()
    setSincronizando(false)
    onSync()
    if (res.ok) {
      Alert.alert(
        'Sincronizado!',
        `Produtos atualizados.\n${res.pendentesEnviados > 0 ? `${res.pendentesEnviados} movimentaç${res.pendentesEnviados === 1 ? 'ão enviada' : 'ões enviadas'}.` : 'Nenhuma pendência.'}`
      )
    } else {
      Alert.alert('Erro', `Não foi possível sincronizar:\n${res.erro}`)
    }
  }

  function formatarData(iso: string | null) {
    if (!iso) return 'Nunca'
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  }

  const iniciaisNome = (usuario?.nome || usuario?.usuario || 'U')
    .split(' ')
    .slice(0, 2)
    .map((n: string) => n[0].toUpperCase())
    .join('')

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Ionicons name="settings" size={22} color={colors.primary} />
        <Text style={styles.titulo}>Configurações</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>

        {/* Usuário logado */}
        <View style={styles.card}>
          <View style={styles.userRow}>
            <View style={styles.userAvatar}>
              <Text style={styles.userAvatarTexto}>{iniciaisNome}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{usuario?.nome || usuario?.usuario}</Text>
              <View style={styles.perfilPill}>
                <Ionicons name="shield-checkmark-outline" size={11} color={colors.primary} />
                <Text style={styles.perfilTexto}>{usuario?.perfil || 'usuário'}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.btnSair}
              onPress={() => Alert.alert('Sair', 'Deseja sair da conta?', [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Sair', style: 'destructive', onPress: onSair },
              ])}
              activeOpacity={0.8}
            >
              <Ionicons name="log-out-outline" size={16} color={colors.danger} />
              <Text style={styles.btnSairTexto}>Sair</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Status de conexão */}
        <View style={[styles.card, styles.statusCard, { borderLeftColor: online ? colors.success : colors.warning }]}>
          <View style={styles.statusTopo}>
            <View style={[styles.statusDot, { backgroundColor: online ? colors.success : colors.warning }]} />
            <Text style={styles.statusTexto}>{online ? 'Conectado' : 'Offline'}</Text>
            <View style={[styles.statusPill, { backgroundColor: online ? colors.successLight : colors.warningLight }]}>
              <Text style={[styles.statusPillTexto, { color: online ? '#166534' : '#92400e' }]}>
                {online ? 'Online' : 'Sem internet'}
              </Text>
            </View>
          </View>

          <View style={styles.syncInfo}>
            <Ionicons name="time-outline" size={14} color={colors.textMuted} />
            <Text style={styles.syncInfoTexto}>Último sync: {formatarData(ultimoSync)}</Text>
          </View>

          {pendentes > 0 && (
            <View style={styles.alertaPendentes}>
              <Ionicons name="cloud-upload-outline" size={16} color="#d97706" />
              <Text style={styles.alertaTexto}>
                {pendentes} movimentaç{pendentes === 1 ? 'ão pendente' : 'ões pendentes'} para enviar
              </Text>
            </View>
          )}
        </View>

        {/* Botão sync */}
        <TouchableOpacity
          style={[styles.btnSync, !online && { opacity: 0.45 }]}
          onPress={sincronizar}
          disabled={sincronizando || !online}
          activeOpacity={0.8}
        >
          {sincronizando ? (
            <ActivityIndicator color="white" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="sync" size={18} color="white" />
              <Text style={styles.btnSyncTexto}>Sincronizar com servidor</Text>
            </View>
          )}
        </TouchableOpacity>

        <Text style={styles.syncHint}>
          {online
            ? 'Sincronização automática ao registrar movimentações'
            : 'Offline — movimentações serão enviadas automaticamente quando a internet voltar'
          }
        </Text>

        {/* Nome de exibição */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="person-outline" size={18} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitulo}>Seu nome</Text>
              <Text style={styles.cardSub}>Aparecerá nos registros de movimentação</Text>
            </View>
          </View>
          <View style={styles.inputWrap}>
            <TextInput
              style={styles.input}
              value={nomeExibicao}
              onChangeText={setNomeExibicao}
              placeholder="Ex: João da Silva"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
            />
          </View>
          <TouchableOpacity
            style={[styles.btnSalvar, salvando && { opacity: 0.6 }]}
            onPress={salvarUsuario}
            disabled={salvando}
            activeOpacity={0.8}
          >
            {salvando ? (
              <ActivityIndicator color="white" size="small" />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="checkmark" size={16} color="white" />
                <Text style={styles.btnSalvarTexto}>Salvar nome</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Informações */}
        <View style={[styles.card, { backgroundColor: colors.bg }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
            <Text style={styles.cardTitulo}>Informações</Text>
          </View>
          {[
            { icon: 'phone-portrait-outline' as const, texto: 'Dados salvos localmente no dispositivo' },
            { icon: 'cloud-upload-outline'   as const, texto: 'Movimentações enviadas automaticamente' },
            { icon: 'refresh-outline'        as const, texto: 'Estoque atualizado do servidor no sync'  },
            { icon: 'business-outline'       as const, texto: 'Sistema: SMS Conceição do Tocantins'     },
          ].map((item, i) => (
            <View key={i} style={styles.infoItem}>
              <Ionicons name={item.icon} size={15} color={colors.primary} />
              <Text style={styles.infoTexto}>{item.texto}</Text>
            </View>
          ))}
        </View>

      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header:  { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, paddingBottom: 8 },
  titulo:  { fontSize: font.xl, fontWeight: '800', color: colors.text },

  card:    { backgroundColor: colors.card, borderRadius: radii.lg, padding: 16, gap: 12, ...(shadows.sm as object) },

  userRow:    { flexDirection: 'row', alignItems: 'center', gap: 14 },
  userAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  userAvatarTexto: { fontSize: font.lg, fontWeight: '800', color: 'white' },
  userName:   { fontSize: font.md, fontWeight: '700', color: colors.text },
  perfilPill: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  perfilTexto:{ fontSize: font.xs, color: colors.primary, fontWeight: '600', textTransform: 'capitalize' },
  btnSair:    { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.dangerLight, borderRadius: radii.md, paddingHorizontal: 12, paddingVertical: 8 },
  btnSairTexto: { color: colors.danger, fontWeight: '700', fontSize: font.sm },

  statusCard:  { borderLeftWidth: 4 },
  statusTopo:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot:   { width: 10, height: 10, borderRadius: 5 },
  statusTexto: { fontSize: font.md, fontWeight: '700', color: colors.text, flex: 1 },
  statusPill:  { borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: 3 },
  statusPillTexto: { fontSize: 11, fontWeight: '700' },
  syncInfo:    { flexDirection: 'row', alignItems: 'center', gap: 6 },
  syncInfoTexto: { fontSize: font.sm, color: colors.textMuted },
  alertaPendentes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.warningLight, borderRadius: radii.sm, padding: 10 },
  alertaTexto: { fontSize: font.sm, color: '#d97706', fontWeight: '600', flex: 1 },

  btnSync:     { backgroundColor: colors.primary, borderRadius: radii.lg, padding: 16, alignItems: 'center', ...(shadows.sm as object) },
  btnSyncTexto:{ color: 'white', fontWeight: '800', fontSize: font.md },
  syncHint:    { fontSize: font.xs, color: colors.textMuted, textAlign: 'center', lineHeight: 18 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitulo:  { fontSize: font.base, fontWeight: '700', color: colors.text },
  cardSub:     { fontSize: font.xs, color: colors.textMuted, marginTop: 1 },
  inputWrap:   { borderWidth: 1.5, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.bg, paddingHorizontal: 12 },
  input:       { paddingVertical: 12, fontSize: font.md, color: colors.text },
  btnSalvar:   { backgroundColor: colors.dark, borderRadius: radii.md, padding: 12, alignItems: 'center' },
  btnSalvarTexto: { color: 'white', fontWeight: '700' },

  infoItem:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoTexto: { fontSize: font.sm, color: colors.textSub, flex: 1 },
})
