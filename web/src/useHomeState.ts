import {useCallback, useEffect, useRef, useState} from 'react'
import {api, errorText} from './api'
import type {Action, HomeState} from './api'

export function useHomeState(token: string, onCreate: () => void) {
  const [state, setState] = useState<HomeState | null>(null)
  const [invite, setInvite] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const pending = useRef<AbortController | null>(null)
  const accessToken = useRef(token)
  const active = useRef(false)

  const refresh = useCallback(async (background = false) => {
    if (!active.current || pending.current || (background && writing.current)) return
    const controller = new AbortController()
    pending.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 25000)
    try {
      const updated = await api<HomeState>(accessToken.current, '/api/state', 'GET', undefined, controller.signal)
      if (pending.current !== controller) return
      setState({
        ...updated,
        members: updated.members ?? [],
        rooms: updated.rooms ?? [],
        templates: updated.templates ?? [],
        tasks: updated.tasks ?? [],
        items: updated.items ?? [],
        furniture: updated.furniture ?? [],
        inventory: updated.inventory ?? [],
        placements: updated.placements ?? {},
      })
      setLoadError('')
    } catch (error) {
      if (pending.current === controller && !background) {
        setLoadError(controller.signal.aborted ? '加载超时，请重试。' : errorText(error))
      }
    } finally {
      window.clearTimeout(timeout)
      if (pending.current === controller) pending.current = null
    }
  }, [])

  function cancelRead() {
    pending.current?.abort()
    pending.current = null
  }

  useEffect(() => {
    active.current = true
    accessToken.current = token
    void refresh()
    function poll() {
      if (!document.hidden) void refresh(true)
    }
    const timer = window.setInterval(poll, 10000)
    document.addEventListener('visibilitychange', poll)
    window.addEventListener('online', poll)
    return () => {
      active.current = false
      cancelRead()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
      window.removeEventListener('online', poll)
    }
  }, [token, refresh])

  function clearError() {
    setActionError('')
    setLoadError('')
  }

  const run: Action = async (path, data, method = 'POST') => {
    if (writing.current) return false
    writing.current = true
    cancelRead()
    setBusy(true)
    clearError()
    setNotice('')
    try {
      const result = await api<{inviteCode?: string} | null>(accessToken.current, path, method, data)
      if (result?.inviteCode) {
        setInvite(result.inviteCode)
        if (path === '/api/household') onCreate()
      }
      if (path === '/api/redeem') setNotice('兑换成功。')
      return true
    } catch (error) {
      setActionError(errorText(error))
      return false
    } finally {
      // Reconcile even after a lost response. Read errors don't undo a committed write.
      cancelRead()
      await refresh()
      writing.current = false
      setBusy(false)
    }
  }

  return {state, invite, notice, setNotice, error: actionError || loadError, clearError, busy, refresh, run}
}
