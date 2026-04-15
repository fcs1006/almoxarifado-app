import { useState, useEffect, useRef } from 'react'
import NetInfo from '@react-native-community/netinfo'
import { sincronizarPendentes, sincronizarTudo } from './sync'
import { contarPendentes, getConfig } from './db'

export function useOnline() {
  const [online, setOnline] = useState(false)
  const [pendentes, setPendentes] = useState(0)
  const [ultimoSync, setUltimoSync] = useState<string | null>(null)
  const eraOnline = useRef(false)

  async function atualizarContador() {
    const c = await contarPendentes()
    setPendentes(c)
    const s = await getConfig('ultimo_sync')
    setUltimoSync(s)
  }

  useEffect(() => {
    atualizarContador()

    const unsubscribe = NetInfo.addEventListener(async state => {
      const agora = !!(state.isConnected && state.isInternetReachable !== false)
      setOnline(agora)

      // Acabou de ficar online → sincroniza
      if (agora && !eraOnline.current) {
        await sincronizarPendentes()
        await atualizarContador()
      }
      eraOnline.current = agora
    })

    return () => unsubscribe()
  }, [])

  async function sincronizar() {
    await sincronizarTudo()
    await atualizarContador()
  }

  return { online, pendentes, ultimoSync, sincronizar, atualizarContador }
}
