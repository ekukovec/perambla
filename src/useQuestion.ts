import { useEffect, useState } from 'react'

/** Which question is open. `close` puts the focus back on the button that asked, found by its id: that button was gone meanwhile */
export function useQuestion<T extends string>() {
  const [open, setOpen] = useState<T>()
  const [back, setBack] = useState<{ id: string }>()
  useEffect(() => document.getElementById(back?.id ?? '')?.focus(), [back])
  const close = (id: string) => {
    setOpen(undefined)
    setBack({ id })
  }
  return [open, setOpen, close] as const
}
