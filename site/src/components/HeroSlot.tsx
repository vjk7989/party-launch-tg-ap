import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react'

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(_e: Error, _i: ErrorInfo) {}
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fixed-aspect box for the 3D drop-in. Renders `children` (lazy ok) in an error boundary, else `fallback`. */
export function HeroSlot({ children, fallback }: { children?: ReactNode; fallback: ReactNode }) {
  const live = children && !reduced()
  return (
    <div data-slot="hero-3d" aria-hidden="true" className="relative h-[320px] w-full md:h-[400px] lg:h-auto overflow-hidden rounded-3xl border bg-accent lg:aspect-[4/3] lg:min-h-[420px]">
      {live ? (
        <Boundary fallback={fallback}>
          <Suspense fallback={fallback}>{children}</Suspense>
        </Boundary>
      ) : (
        fallback
      )}
    </div>
  )
}
