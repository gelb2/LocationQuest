/** Ends a request that a weak connection has left hanging. Every caller can safely send it again. */
export const within = (seconds: number) => AbortSignal.timeout?.(seconds * 1000)
