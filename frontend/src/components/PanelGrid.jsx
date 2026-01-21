/**
 * PanelGrid - Responsive grid layout for visualization panels
 */

import React from 'react'

export function PanelGrid({ children }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 auto-rows-fr">
      {children}
    </div>
  )
}

/**
 * Panel - Base container for visualization panels
 */
export function Panel({ title, children, className = '', headerRight, minHeight = '300px' }) {
  return (
    <div 
      className={`bg-nn-surface rounded-lg border border-nn-border overflow-hidden flex flex-col ${className}`}
      style={{ minHeight }}
    >
      <div className="flex items-center justify-between px-4 py-2 border-b border-nn-border bg-nn-surface-2/50">
        <h3 className="font-medium text-sm">{title}</h3>
        {headerRight && <div className="flex items-center gap-2">{headerRight}</div>}
      </div>
      <div className="flex-1 p-4 overflow-auto">
        {children}
      </div>
    </div>
  )
}

/**
 * PanelPlaceholder - Shown when no data is available
 */
export function PanelPlaceholder({ message = 'No data available' }) {
  return (
    <div className="h-full flex items-center justify-center text-nn-text-dim text-sm">
      {message}
    </div>
  )
}
