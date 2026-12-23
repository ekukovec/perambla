import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = { question: ReactNode; yes: string; no: string; onYes: () => void; onNo: () => void }

/** A question in the page instead of a browser dialog. It opens on the safe answer, and Escape gives that answer too. Its buttons never send a form around it */
export function Ask({ question, yes, no, onYes, onNo }: Props) {
  const id = useId()
  const safe = useRef<HTMLButtonElement>(null)
  useEffect(() => safe.current?.focus(), [])
  return (
    <div className="confirm" role="alertdialog" aria-labelledby={id} onKeyDown={(event) => event.key === 'Escape' && onNo()}>
      <p id={id}>{question}</p>
      <button type="button" className="button ink" onClick={onYes}>
        {yes}
      </button>
      <button ref={safe} type="button" className="button plain" onClick={onNo}>
        {no}
      </button>
    </div>
  )
}
