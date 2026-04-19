import React, { useState, useEffect } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, Platform, ActivityIndicator } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'

import LoginScreen from './src/screens/LoginScreen'
import DashboardScreen from './src/screens/DashboardScreen'
import ScannerScreen from './src/screens/ScannerScreen'
import ProdutosScreen from './src/screens/ProdutosScreen'
import CadastroProdutoScreen from './src/screens/CadastroProdutoScreen'
import MovimentacoesScreen from './src/screens/MovimentacoesScreen'
import RelatorioScreen from './src/screens/RelatorioScreen'
import ConfigScreen from './src/screens/ConfigScreen'

import { useOnline } from './src/lib/useOnline'
import { sincronizarTudo } from './src/lib/sync'
import { getDb } from './src/lib/db'
import { colors, shadows } from './src/theme'
import * as Updates from 'expo-updates'

type Aba = 'dashboard' | 'scanner' | 'produtos' | 'cadastro' | 'movs' | 'relatorio' | 'config'

const ABAS: { id: Aba; ativo: any; inativo: any; label: string }[] = [
  { id: 'dashboard', ativo: 'home',             inativo: 'home-outline',             label: 'Início'   },
  { id: 'scanner',   ativo: 'scan',              inativo: 'scan-outline',              label: 'Scanner'  },
  { id: 'produtos',  ativo: 'cube',              inativo: 'cube-outline',              label: 'Produtos' },
  { id: 'cadastro',  ativo: 'add-circle',        inativo: 'add-circle-outline',        label: 'Cadastro' },
  { id: 'movs',      ativo: 'swap-horizontal',   inativo: 'swap-horizontal-outline',   label: 'Movs.'    },
  { id: 'relatorio', ativo: 'bar-chart',         inativo: 'bar-chart-outline',         label: 'Relatório'},
  { id: 'config',    ativo: 'settings',          inativo: 'settings-outline',          label: 'Config'   },
]

export default function App() {
  const [aba, setAba] = useState<Aba>('dashboard')
  const [refresh, setRefresh] = useState(0)
  const [dbPronto, setDbPronto] = useState(false)
  const [usuario, setUsuario] = useState<any>(null)
  const [atualizando, setAtualizando] = useState(false)
  const { online, pendentes, ultimoSync, atualizarContador } = useOnline()

  useEffect(() => {
    async function init() {
      // Verifica atualização antes de qualquer coisa
      try {
        const update = await Updates.checkForUpdateAsync()
        if (update.isAvailable) {
          setAtualizando(true)
          await Updates.fetchUpdateAsync()
          await Updates.reloadAsync()
          return
        }
      } catch {}

      await getDb()
      const salvo = await AsyncStorage.getItem('sms_user')
      if (salvo) setUsuario(JSON.parse(salvo))
      setDbPronto(true)

      sincronizarTudo().then(() => setRefresh(r => r + 1)).catch(() => {})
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

  if (atualizando) {
    return (
      <View style={styles.loading}>
        <View style={styles.loadingIconBox}>
          <Ionicons name="cloud-download" size={48} color="white" />
        </View>
        <Text style={styles.loadingTitulo}>Atualizando</Text>
        <Text style={styles.loadingTexto}>Baixando nova versão, aguarde...</Text>
        <ActivityIndicator color="rgba(255,255,255,0.7)" style={{ marginTop: 8 }} />
      </View>
    )
  }

  if (!dbPronto) {
    return (
      <View style={styles.loading}>
        <View style={styles.loadingIconBox}>
          <Ionicons name="cube" size={48} color="white" />
        </View>
        <Text style={styles.loadingTitulo}>Almoxarifado</Text>
        <Text style={styles.loadingTexto}>Iniciando sistema...</Text>
      </View>
    )
  }

  if (!usuario) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <LoginScreen onLogin={u => setUsuario(u)} />
      </SafeAreaProvider>
    )
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />

      {/* Barra de status online/offline */}
      <View style={[styles.statusBar, { backgroundColor: online ? colors.successLight : colors.warningLight }]}>
        <View style={[styles.statusDot, { backgroundColor: online ? colors.success : colors.warning }]} />
        <Text style={[styles.statusTexto, { color: online ? '#166534' : '#92400e' }]}>
          {online ? 'Online' : 'Offline — dados salvos localmente'}
        </Text>
        {pendentes > 0 && (
          <View style={styles.pendentePill}>
            <Ionicons name="time-outline" size={10} color="#d97706" />
            <Text style={styles.pendenteTexto}>{pendentes} pendente{pendentes !== 1 ? 's' : ''}</Text>
          </View>
        )}
      </View>

      {/* Tela ativa */}
      <View style={styles.content}>
        {aba === 'dashboard' && <DashboardScreen online={online} refresh={refresh} onNavegarPara={a => setAba(a as Aba)} />}
        {aba === 'scanner'   && <ScannerScreen online={online} onMovimento={onMovimento} />}
        {aba === 'produtos'  && <ProdutosScreen online={online} refresh={refresh} onMovimento={onMovimento} usuario={usuario} />}
        {aba === 'cadastro'  && <CadastroProdutoScreen online={online} onSalvo={() => setRefresh(r => r + 1)} />}
        {aba === 'movs'      && <MovimentacoesScreen online={online} refresh={refresh} />}
        {aba === 'relatorio' && <RelatorioScreen online={online} />}
        {aba === 'config'    && <ConfigScreen online={online} pendentes={pendentes} ultimoSync={ultimoSync} onSync={onSync} usuario={usuario} onSair={sair} />}
      </View>

      {/* Tab bar moderna */}
      <View style={styles.tabBar}>
        {ABAS.map(a => {
          const isAtivo = aba === a.id
          return (
            <TouchableOpacity
              key={a.id}
              style={styles.tabItem}
              onPress={() => setAba(a.id)}
              activeOpacity={0.7}
            >
              <View style={[styles.tabIconWrap, isAtivo && styles.tabIconWrapAtivo]}>
                <Ionicons
                  name={isAtivo ? a.ativo : a.inativo}
                  size={22}
                  color={isAtivo ? colors.primary : colors.textMuted}
                />
                {a.id === 'movs' && pendentes > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeTexto}>{pendentes > 9 ? '9+' : pendentes}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.tabLabel, isAtivo && styles.tabLabelAtivo]}>{a.label}</Text>
            </TouchableOpacity>
          )
        })}
      </View>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    gap: 16,
  },
  loadingIconBox: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingTitulo: { fontSize: 26, fontWeight: '800', color: 'white' },
  loadingTexto:  { fontSize: 14, color: 'rgba(255,255,255,0.7)', fontWeight: '500' },

  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 5,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  statusDot:    { width: 7, height: 7, borderRadius: 4 },
  statusTexto:  { fontSize: 11, fontWeight: '600', flex: 1 },
  pendentePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pendenteTexto: { fontSize: 10, color: '#d97706', fontWeight: '700' },

  content: { flex: 1 },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingBottom: Platform.OS === 'ios' ? 20 : 6,
    paddingTop: 6,
    ...(shadows.sm as object),
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  tabIconWrap: {
    width: 40,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tabIconWrapAtivo: {
    backgroundColor: colors.primaryLight,
  },
  tabLabel: {
    fontSize: 9,
    color: colors.textMuted,
    fontWeight: '600',
  },
  tabLabelAtivo: {
    color: colors.primary,
    fontWeight: '800',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: colors.danger,
    borderRadius: 8,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeTexto: { color: 'white', fontSize: 8, fontWeight: '800' },
})
