import React, { useState, useEffect } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import AsyncStorage from '@react-native-async-storage/async-storage'
import ScannerScreen from './src/screens/ScannerScreen'
import EstoqueScreen from './src/screens/EstoqueScreen'
import MovimentacoesScreen from './src/screens/MovimentacoesScreen'
import ConfigScreen from './src/screens/ConfigScreen'
import LoginScreen from './src/screens/LoginScreen'
import CadastroProdutoScreen from './src/screens/CadastroProdutoScreen'
import { useOnline } from './src/lib/useOnline'
import { sincronizarTudo } from './src/lib/sync'
import { getDb } from './src/lib/db'

type Aba = 'scanner' | 'cadastro' | 'estoque' | 'movs' | 'config'

const ABAS: { id: Aba; icon: string; label: string }[] = [
  { id: 'scanner',  icon: '📷', label: 'Scanner' },
  { id: 'cadastro', icon: '➕', label: 'Cadastro' },
  { id: 'estoque',  icon: '📦', label: 'Estoque' },
  { id: 'movs',     icon: '🔄', label: 'Histórico' },
  { id: 'config',   icon: '⚙️',  label: 'Config' },
]

export default function App() {
  const [aba, setAba] = useState<Aba>('scanner')
  const [refresh, setRefresh] = useState(0)
  const [dbPronto, setDbPronto] = useState(false)
  const [usuario, setUsuario] = useState<any>(null)
  const { online, pendentes, ultimoSync, atualizarContador } = useOnline()

  useEffect(() => {
    async function init() {
      await getDb()
      // Verifica sessão salva
      const salvo = await AsyncStorage.getItem('sms_user')
      if (salvo) setUsuario(JSON.parse(salvo))
      setDbPronto(true)
      try {
        await sincronizarTudo()
        setRefresh(r => r + 1)
      } catch (_) {}
    }
    init()
  }, [])

  function onMovimento() {
    setRefresh(r => r + 1)
    atualizarContador()
  }

  async function onSync() {
    setRefresh(r => r + 1)
    await atualizarContador()
  }

  async function sair() {
    await AsyncStorage.removeItem('sms_user')
    setUsuario(null)
  }

  if (!dbPronto) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingIcon}>📦</Text>
        <Text style={styles.loadingTexto}>Iniciando Almoxarifado...</Text>
      </View>
    )
  }

  if (!usuario) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <LoginScreen onLogin={u => setUsuario(u)} />
      </SafeAreaProvider>
    )
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />

      {/* Barra online/offline */}
      <View style={[styles.statusBar, { backgroundColor: online ? '#f0fdf4' : '#fffbeb' }]}>
        <View style={[styles.statusDot, { backgroundColor: online ? '#10b981' : '#f59e0b' }]} />
        <Text style={[styles.statusTexto, { color: online ? '#166534' : '#92400e' }]}>
          {online ? 'Online' : 'Offline — dados salvos localmente'}
        </Text>
        {pendentes > 0 && (
          <View style={styles.pendenteBadge}>
            <Text style={styles.pendenteTexto}>{pendentes} pendente{pendentes !== 1 ? 's' : ''}</Text>
          </View>
        )}
      </View>

      {/* Tela ativa */}
      <View style={styles.content}>
        {aba === 'scanner'  && <ScannerScreen online={online} onMovimento={onMovimento} />}
        {aba === 'cadastro' && <CadastroProdutoScreen online={online} onSalvo={() => setRefresh(r => r + 1)} />}
        {aba === 'estoque'  && <EstoqueScreen refresh={refresh} />}
        {aba === 'movs'     && <MovimentacoesScreen refresh={refresh} />}
        {aba === 'config'   && <ConfigScreen online={online} pendentes={pendentes} ultimoSync={ultimoSync} onSync={onSync} usuario={usuario} onSair={sair} />}
      </View>

      {/* Tab bar */}
      <View style={styles.tabBar}>
        {ABAS.map(a => (
          <TouchableOpacity key={a.id} style={styles.tabItem} onPress={() => setAba(a.id)} activeOpacity={0.7}>
            <Text style={[styles.tabIcon, aba === a.id && styles.tabIconAtivo]}>{a.icon}</Text>
            <Text style={[styles.tabLabel, aba === a.id && styles.tabLabelAtivo]}>{a.label}</Text>
            {a.id === 'movs' && pendentes > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeTexto}>{pendentes}</Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc', gap: 12 },
  loadingIcon: { fontSize: 56 },
  loadingTexto: { fontSize: 16, color: '#64748b', fontWeight: '600' },
  statusBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 6, gap: 6, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusTexto: { fontSize: 12, fontWeight: '600', flex: 1 },
  pendenteBadge: { backgroundColor: '#fef3c7', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  pendenteTexto: { fontSize: 11, color: '#d97706', fontWeight: '700' },
  content: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingBottom: Platform.OS === 'ios' ? 20 : 8,
    paddingTop: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 2, position: 'relative' },
  tabIcon: { fontSize: 22, opacity: 0.4 },
  tabIconAtivo: { opacity: 1 },
  tabLabel: { fontSize: 10, color: '#94a3b8', fontWeight: '600' },
  tabLabelAtivo: { color: '#4f46e5', fontWeight: '800' },
  badge: { position: 'absolute', top: -2, right: '15%', backgroundColor: '#ef4444', borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeTexto: { color: 'white', fontSize: 10, fontWeight: '700' },
})
