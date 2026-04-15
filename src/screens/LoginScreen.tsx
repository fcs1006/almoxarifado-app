import React, { useState } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ActivityIndicator, KeyboardAvoidingView, Platform, Alert
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { supabase } from '../lib/supabase'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { setConfig } from '../lib/db'

interface Props {
  onLogin: (usuario: any) => void
}

export default function LoginScreen({ onLogin }: Props) {
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [senhaVisivel, setSenhaVisivel] = useState(false)

  async function entrar() {
    if (!usuario.trim() || !senha.trim()) {
      setErro('Informe usuário e senha.')
      return
    }
    setCarregando(true)
    setErro('')

    try {
      const { data, error } = await supabase.rpc('fazer_login', {
        p_usuario: usuario.trim(),
        p_senha: senha.trim(),
      })

      if (error || !data?.ok) {
        setErro(data?.error || error?.message || 'Usuário ou senha incorretos.')
        setCarregando(false)
        return
      }

      // Salva sessão
      await AsyncStorage.setItem('sms_user', JSON.stringify(data))
      await setConfig('usuario', data.nome || usuario.trim())
      onLogin(data)
    } catch (e: any) {
      setErro('Sem conexão com o servidor. Verifique a internet.')
    }

    setCarregando(false)
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inner}
      >
        {/* Logo */}
        <View style={styles.logoArea}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoIcon}>📦</Text>
          </View>
          <Text style={styles.logoTitulo}>Almoxarifado</Text>
          <Text style={styles.logoSub}>SMS Conceição do Tocantins</Text>
        </View>

        {/* Formulário */}
        <View style={styles.card}>
          <Text style={styles.cardTitulo}>Entrar</Text>

          <Text style={styles.label}>Usuário</Text>
          <TextInput
            style={styles.input}
            value={usuario}
            onChangeText={v => { setUsuario(v); setErro('') }}
            placeholder="Nome de usuário"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />

          <Text style={styles.label}>Senha</Text>
          <View style={styles.senhaContainer}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              value={senha}
              onChangeText={v => { setSenha(v); setErro('') }}
              placeholder="Senha"
              secureTextEntry={!senhaVisivel}
              returnKeyType="done"
              onSubmitEditing={entrar}
            />
            <TouchableOpacity
              style={styles.olhoBtn}
              onPress={() => setSenhaVisivel(v => !v)}
            >
              <Text style={styles.olhoIcon}>{senhaVisivel ? '🙈' : '👁'}</Text>
            </TouchableOpacity>
          </View>

          {erro ? (
            <View style={styles.erroBox}>
              <Text style={styles.erroTexto}>⚠️ {erro}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.btnEntrar, carregando && { opacity: 0.6 }]}
            onPress={entrar}
            disabled={carregando}
          >
            {carregando
              ? <ActivityIndicator color="white" />
              : <Text style={styles.btnEntrarTexto}>Entrar</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.rodape}>
          Use as mesmas credenciais do sistema web
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  inner: { flex: 1, justifyContent: 'center', padding: 24, gap: 20 },
  logoArea: { alignItems: 'center', gap: 8 },
  logoCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#4f46e5', alignItems: 'center', justifyContent: 'center', shadowColor: '#4f46e5', shadowOpacity: 0.4, shadowRadius: 12, elevation: 8 },
  logoIcon: { fontSize: 38 },
  logoTitulo: { fontSize: 26, fontWeight: '800', color: '#0f172a' },
  logoSub: { fontSize: 13, color: '#64748b', fontWeight: '500' },
  card: { backgroundColor: 'white', borderRadius: 20, padding: 24, gap: 4, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 16, elevation: 4 },
  cardTitulo: { fontSize: 18, fontWeight: '800', color: '#0f172a', marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, padding: 14, fontSize: 15, backgroundColor: '#f8fafc', marginBottom: 4 },
  senhaContainer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  olhoBtn: { padding: 14, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, backgroundColor: '#f8fafc' },
  olhoIcon: { fontSize: 16 },
  erroBox: { backgroundColor: '#fef2f2', borderRadius: 10, padding: 12, marginTop: 4 },
  erroTexto: { color: '#dc2626', fontSize: 13, fontWeight: '600' },
  btnEntrar: { backgroundColor: '#4f46e5', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 16 },
  btnEntrarTexto: { color: 'white', fontWeight: '800', fontSize: 16 },
  rodape: { textAlign: 'center', fontSize: 12, color: '#94a3b8' },
})
