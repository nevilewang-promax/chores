import {useEffect,useRef} from 'react'
import type {ReactNode} from 'react'

export function Sheet({label,close,children}:{label:string;close:()=>void;children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog = ref.current
    dialog?.showModal()
    return ()=>{ dialog?.close() }
  },[])
  return <dialog ref={ref} className="sheet" aria-label={label} onCancel={event=>{event.preventDefault();close()}} onClick={event=>{
    if(event.target===event.currentTarget) close()
  }}>
    <div className="sheet-content">
      <button type="button" className="round-button close-sheet" aria-label="关闭" onClick={close}>×</button>
      {children}
    </div>
  </dialog>
}
