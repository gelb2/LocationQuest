import { useRef, type FormEvent } from 'react'

/**
 * Props for a form that sends itself. A submit made before the page is ready is kept by React and runs through `action`.
 * With `onSubmit` alone the browser would reload the page and put the fields, passwords included, in its address.
 */
export function useSubmit(send: (data: FormData) => Promise<void>) {
  const sending = useRef(false)
  async function start(data: FormData) {
    if (sending.current) return
    sending.current = true
    await send(data).finally(() => { sending.current = false })
  }
  return {
    action: (data: FormData) => { setTimeout(start, 0, data) },
    onSubmit: (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      void start(new FormData(event.currentTarget))
    },
  }
}
