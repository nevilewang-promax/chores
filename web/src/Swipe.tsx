import {useRef, useState} from 'react'
import type {PointerEvent, ReactNode} from 'react'

type SwipeAction = {label: string; run: () => void | Promise<boolean>}
type SwipeProps = {
  left: SwipeAction
  right: SwipeAction
  busy: boolean
  compact?: boolean
  children: ReactNode
}

const threshold = 65

export function Swipe({left, right, busy, compact = false, children}: SwipeProps) {
  const start = useRef<{id: number; x: number; y: number} | null>(null)
  const [offset, setOffset] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const progress = Math.min(Math.abs(offset) / threshold, 1)
  const tilt = compact ? 0 : Math.max(-6, Math.min(6, offset / 24))

  function down(event: PointerEvent<HTMLDivElement>) {
    if (busy || leaving || !event.isPrimary || event.button !== 0) return
    start.current = {id: event.pointerId, x: event.clientX, y: event.clientY}
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const point = start.current
    if (!point || point.id !== event.pointerId) return
    const distance = event.clientX - point.x
    setOffset(compact ? Math.max(-120, Math.min(120, distance)) : distance)
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (start.current?.id !== event.pointerId) return
    start.current = null
    setOffset(0)
  }

  async function commit(card: HTMLDivElement, direction: number) {
    const action = direction > 0 ? right : left
    if (compact || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOffset(0)
      await action.run()
      return
    }
    setLeaving(true)
    const exit = direction * (card.offsetWidth + card.offsetHeight * 0.1 + 16)
    const animation = card.animate([
      {transform: getComputedStyle(card).transform},
      {transform: `translateX(${exit}px) rotate(${direction * 6}deg)`},
    ], {duration: 180, easing: 'ease-out', fill: 'forwards'})
    try {
      await animation.finished
      if (card.isConnected) await action.run()
    } finally {
      animation.cancel()
      setOffset(0)
      setLeaving(false)
    }
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    const point = start.current
    if (!point || point.id !== event.pointerId) return
    start.current = null
    const distance = event.clientX - point.x
    if (busy || Math.abs(distance) < threshold || Math.abs(event.clientY - point.y) > Math.abs(distance)) {
      setOffset(0)
      return
    }
    void commit(event.currentTarget, Math.sign(distance))
  }

  return <div className={compact ? 'swipe-row' : 'swipe-card'} tabIndex={0} aria-label={`左滑或按左方向键${left.label}，右滑或按右方向键${right.label}`}
    style={{transition: start.current || leaving ? 'none' : undefined, transform:`translateX(${offset}px) rotate(${tilt}deg)`}}
    onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onKeyDown={event=>{
      if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return
      event.preventDefault()
      if (!busy && !leaving && !start.current && !event.repeat) void commit(event.currentTarget, event.key==='ArrowLeft' ? -1 : 1)
    }}>
      <div className={compact ? 'swipe-row-content' : 'swipe-content'} style={{opacity:1-progress,filter:`blur(${progress*6}px)`}}>
        {children}
      </div>
      <div className="swipe-feedback" data-direction={offset<0 ? 'left' : 'right'} aria-hidden="true" style={{opacity:progress}}>
        {offset<0 ? `← ${left.label}` : `${right.label} →`}
      </div>
  </div>
}
