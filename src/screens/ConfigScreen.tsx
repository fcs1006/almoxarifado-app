import React, { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  Alert, ScrollView, ActivityIndicator
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getConfig, setConfig, contarPendentes, getHistoricoLocal } from '../lib/db'
import { sincronizarTudo } from '../lib/sync'

interface Props {
  online: boolean
  pendentes: number
  ultimoSync: string | null
  onSync: () => void
  usuario: any
  onSair: () => void
}

export default function ConfigScreen({ online, pendentes, ultimoSync, onSync, usuario, onSair }: Props) {
  const [nomeExibicao, setNomeExibicao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [sincronizando, setSincronizando] = useState(false)

  useEffect(() => {
    getConfig('usuario').then(u => setNomeExibicao(u || ''))
  }, [])

  async function salvarUsuario() {
    if (!nomeExibicao.trim()) { Alert.alert('Informe seu nome'); return }
    await setConfig('usuario', nomeExibicao.trim())
    Alert.alert('Salvo!', 'Nome registrado com sucesso.')
  }

  async function sincronizar() {
    if (!online) { Alert.alert('Sem internet', 'Conecte-se à internet para sincronizar.'); return }
    setSincronizando(true)
    const res = await sincronizarTudo()
    setSincronizando(false)
    onSync()
    if (res.ok) {
      Alert.alert('Sincronizado!', `✅ Produtos atualizados.\n${res.pendentesEnviados > 0 ? `📤 ${res.pendentesEnviados} movimentaç${res.pendentesEnviados === 1 ? 'ão enviada' : 'ões enviadas'}.` : 'Nenhuma pendência.'}`)
    } else {
      Alert.alert('Erro', `Não foi possível sincronizar:\n${res.erro}`)
    }
  }

  function formatarData(iso: string | null) {
    if (!iso) return 'Nunca'
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Text style={styles.titulo}>⚙️ Configurações</Text>

        {/* Usuário logado */}
        <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <View style={{ gap: 2 }}>
            <Text style={styles.cardTitulo}>👤 {usuario?.nome || usuario?.usuario}</Text>
            <Text style={styles.subTexto}>{usuario?.perfil || 'usuário'}</Text>
          </View>
          <TouchableOpacity
            style={{ backgroundColor: '#fef2f2', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 }}
            onPress={() => Alert.alert('Sair', 'Deseja sair da conta?', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Sair', style: 'destructive', onPress: onSair },
            ])}
          >
            <Text style={{ color: '#dc2626', fontWeight: '700', fontSize: 13 }}>Sair</Text>
          </TouchableOpacity>
        </View>

        {/* Status de conexão */}
        <View style={[styles.card, { borderLeftColor: online ? '#10b981' : '#f59e0b', borderLeftWidth: 4 }]}>
          <Text style={styles.cardTitulo}>Status</Text>
          <View style={styles.statusRow}>
            <View style={[styles.dot, { backgroundColor: online ? '#10b981' : '#f59e0b' }]} />
            <Text style={styles.statusTexto}>{online ? 'Online' : 'Offline'}</Text>
          </View>
          <Text style={styles.subTexto}>Último sync: {formatarData(ultimoSync)}</Text>
          {pendentes > 0 && (
            <View style={styles.alertaPendentes}>
              <Text style={styles.alertaTexto}>⏳ {pendentes} movimentaç{pendentes === 1 ? 'ão pendente' : 'ões pendentes'} para enviar</Text>
            </View>
          )}
        </View>

        {/* Sincronizar */}
        <TouchableOpacity
          style={[styles.btnSync, !online && { opacity: 0.5 }]}
          onPress={sincronizar}
          disabled={sincronizando || !online}
        >
          {sincronizando
            ? <ActivityIndicator color="white" />
            : <Text style={styles.btnSyncTexto}>🔄 Sincronizar com servidor</Text>}
        </TouchableOpacity>

        <Text style={styles.syncInfo}>
          {online
            ? 'Sincronização automática ao registrar movimentações'
            : 'Offline — movimentações são salvas localmente e enviadas automaticamente quando a internet voltar'}
        </Text>

        {/* Nome do usuário */}
        <View style={styles.card}>
          <Text style={styles.cardTitulo}>Seu nome</Text>
          <Text style={styles.subTexto}>Aparecerá nos registros de movimentação</Text>
          <TextInput
            style={styles.input}
            value={nomeExibicao}
            onChangeText={setNomeExibicao}
            placeholder="Ex: João da Silva"
            autoCapitalize="words"
          />
          <TouchableOpacity style={styles.btnSalvar} onPress={salvarUsuario}>
            <Text style={styles.btnSalvarTexto}>Salvar nome</Text>
          </TouchableOpacity>
        </View>

        {/* Info */}
        <View style={[styles.card, { backgroundColor: '#f8fafc' }]}>
          <Text style={styles.cardTitulo}>Informações</Text>
          <Text style={styles.infoLinha}>• Dados salvos localmente no dispositivo</Text>
          <Text style={styles.infoLinha}>• Movimentações enviadas automaticamente</Text>
          <Text style={styles.infoLinha}>• Estoque atualizado do servidor no sync</Text>
          <Text style={styles.infoLinha}>• Sistema: SMS Conceição do Tocantins</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  titulo: { fontSize: 20, fontWeight: '800', color: '#0f172a', marginBottom: 4 },
  card: { backgroundColor: 'white', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#f1f5f9', gap: 8 },
  cardTitulo: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  statusTexto: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  subTexto: { fontSize: 12, color: '#94a3b8' },
  alertaPendentes: { backgroundColor: '#fffbeb', borderRadius: 8, padding: 10 },
  alertaTexto: { fontSize: 13, color: '#d97706', fontWeight: '600' },
  btnSync: { backgroundColor: '#4f46e5', borderRadius: 12, padding: 16, alignItems: 'center' },
  btnSyncTexto: { color: 'white', fontWeight: '800', fontSize: 15 },
  syncInfo: { fontSize: 12, color: '#94a3b8', textAlign: 'center', lineHeight: 18 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, fontSize: 15 },
  btnSalvar: { backgroundColor: '#1e293b', borderRadius: 10, padding: 12, alignItems: 'center' },
  btnSalvarTexto: { color: 'white', fontWeight: '700' },
  infoLinha: { fontSize: 13, color: '#64748b', lineHeight: 22 },
})
