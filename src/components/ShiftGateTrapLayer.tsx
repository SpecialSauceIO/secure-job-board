'use client'

import type { ClientHandshakePayload } from '@shiftgate/connect/react'

/**
 * Renders the invisible, CSS-occluded polymorphic Chameleon DOM trap stack so
 * `resolvePaintedPrimaryNodeId()` resolves the real painted primary node while
 * leaving the customer UI 100% visually untouched.
 */
export function ShiftGateTrapLayer({
  handshake,
}: {
  handshake: ClientHandshakePayload | null
}) {
  if (!handshake?.chameleon) return null

  return (
    <div
      style={{
        position: 'fixed',
        right: 2,
        bottom: 2,
        width: 18,
        height: 18,
        opacity: 0.001,
        overflow: 'hidden',
        zIndex: 1,
      }}
    >
      <style>{handshake.chameleon.cssText}</style>
      <div
        className={handshake.chameleon.containerClass}
        style={{ width: 18, height: 18 }}
      >
        {handshake.chameleon.nodes.map((node) => (
          <button
            key={node.id}
            id={node.id}
            type="button"
            tabIndex={-1}
            className={node.className}
            style={{ width: 18, height: 18, padding: 0, border: 0 }}
          >
            {node.label}
          </button>
        ))}
      </div>
    </div>
  )
}
