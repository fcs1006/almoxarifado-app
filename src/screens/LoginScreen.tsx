import React, { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ActivityIndicator, KeyboardAvoidingView, Platform,
  ImageBackground,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../lib/supabase'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { setConfig } from '../lib/db'
import { getAppConfig, aplicarMascara, AppConfig } from '../lib/appConfig'
import { colors, radii, shadows, font } from '../theme'

const BG = require('../../assets/conceicao-bg.jpg')

const CONFIG_PADRAO: AppConfig = {
  login_campo:       'cpf',
  login_label:       'CPF',
  login_placeholder: '000.000.000-00',
  login_mascara:     'cpf',
  login_teclado:     'numeric',
}

interface Props {
  onLogin: (usuario: any) => void
}

export default function LoginScreen({ onLogin }: Props) {
  const [config, setAppConfig]   = useState<AppConfig>(CONFIG_PADRAO)
  const [usuario, setUsuario]    = useState('')
  const [senha, setSenha]        = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro]          = useState('')
  const [senhaVisivel, setSenhaVisivel] = useState(false)

  useEffect(() => {
    getAppConfig().then(setAppConfig).catch(() => {})
  }, [])

  function onChangeUsuario(v: string) {
    setUsuario(aplicarMascara(v, config.login_mascara))
    setErro('')
  }

  async function entrar() {
    if (!usuario.trim() || !senha.trim()) {
      setErro(`Informe o ${config.login_label} e a senha.`)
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
        setErro(data?.error || error?.message || `${config.login_label} ou senha incorretos.`)
        setCarregando(false)
        return
      }

      await AsyncStorage.setItem('sms_user', JSON.stringify(data))
      await setConfig('usuario', data.nome || usuario.trim())
      onLogin(data)
    } catch {
      setErro('Sem conexão com o servidor. Verifique a internet.')
    }

    setCarregando(false)
  }

  return (
    <ImageBackground source={BG} style={styles.bg} resizeMode="cover">
      <View style={styles.overlay} />
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.inner}
        >
          {/* Logo */}
          <View style={styles.logoArea}>
            <View style={styles.logoCircle}>
              <Ionicons name="cube" size={40} color="white" />
            </View>
            <Text style={styles.logoTitulo}>Almoxarifado</Text>
            <Text style={styles.logoSub}>SMS Conceição do Tocantins</Text>
          </View>

          {/* Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitulo}>Entrar na conta</Text>

            {/* Campo dinâmico (CPF ou usuário) */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>{config.login_label}</Text>
              <View style={styles.inputWrap}>
                <Ionicons
                  name={config.login_campo === 'cpf' ? 'card-outline' : 'person-outline'}
                  size={18}
                  color={colors.textMuted}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  value={usuario}
                  onChangeText={onChangeUsuario}
                  placeholder={config.login_placeholder}
                  placeholderTextColor={colors.textMuted}
                  keyboardType={config.login_teclado === 'numeric' ? 'numeric' : 'default'}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                />
              </View>
            </View>

            {/* Senha */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Senha</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={senha}
                  onChangeText={v => { setSenha(v); setErro('') }}
                  placeholder="Senha"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!senhaVisivel}
                  returnKeyType="done"
                  onSubmitEditing={entrar}
                />
                <TouchableOpacity style={styles.olhoBtn} onPress={() => setSenhaVisivel(v => !v)}>
                  <Ionicons
                    name={senhaVisivel ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Erro */}
            {erro ? (
              <View style={styles.erroBox}>
                <Ionicons name="warning-outline" size={14} color={colors.danger} />
                <Text style={styles.erroTexto}>{erro}</Text>
              </View>
            ) : null}

            {/* Botão */}
            <TouchableOpacity
              style={[styles.btnEntrar, carregando && { opacity: 0.6 }]}
              onPress={entrar}
              disabled={carregando}
              activeOpacity={0.8}
            >
              {carregando ? (
                <ActivityIndicator color="white" />
              ) : (
                <View style={styles.btnEntrarInner}>
                  <Ionicons name="log-in-outline" size={20} color="white" />
                  <Text style={styles.btnEntrarTexto}>Entrar</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.rodape}>
            Use as mesmas credenciais do sistema web
          </Text>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ImageBackground>
  )
}

const styles = StyleSheet.create({
  bg:      { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,15,30,0.55)' },
  container: { flex: 1, backgroundColor: 'transparent' },
  inner:   { flex: 1, justifyContent: 'center', padding: 24, gap: 24 },

  logoArea:   { alignItems: 'center', gap: 10 },
  logoCircle: {
    width: 88, height: 88, borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    ...(shadows.lg as object),
  },
  logoTitulo: { fontSize: 28, fontWeight: '800', color: 'white', letterSpacing: -0.5 },
  logoSub:    { fontSize: 13, color: 'rgba(255,255,255,0.75)', fontWeight: '500' },

  card: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: radii.xl, padding: 24, gap: 16,
    ...(shadows.lg as object),
  },
  cardTitulo: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 4 },

  inputGroup: { gap: 6 },
  label:      { fontSize: 13, fontWeight: '600', color: colors.textSub },
  inputWrap:  {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: colors.border,
    borderRadius: radii.md, backgroundColor: colors.bg,
    paddingHorizontal: 12,
  },
  inputIcon:  { marginRight: 8 },
  input:      { flex: 1, paddingVertical: 13, fontSize: 15, color: colors.text },
  olhoBtn:    { padding: 4 },

  erroBox: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.dangerLight, borderRadius: radii.sm,
    padding: 12, borderWidth: 1, borderColor: '#fecaca',
  },
  erroTexto: { color: colors.danger, fontSize: 13, fontWeight: '600', flex: 1 },

  btnEntrar:      { backgroundColor: colors.primary, borderRadius: radii.md, padding: 16, alignItems: 'center', marginTop: 4 },
  btnEntrarInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnEntrarTexto: { color: 'white', fontWeight: '800', fontSize: 16 },

  rodape: { textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.6)' },
})
