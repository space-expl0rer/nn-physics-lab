/**
 * NN Physics Lab - Main Application
 * 
 * A visualization tool for understanding neural network training dynamics.
 * Built for the physics of AI research community.
 */

import React, { useEffect, useRef, useState } from 'react'
import { useStore } from './stores/useStore'

// Components
import { Header } from './components/Header'
import { Timeline } from './components/Timeline'
import { FileLoader } from './components/FileLoader'
import { PanelGrid } from './components/PanelGrid'
import { LossPanel } from './components/panels/LossPanel'
import { ActivationsPanel } from './components/panels/ActivationsPanel'
import { GradientsPanel } from './components/panels/GradientsPanel'
import { WeightsPanel } from './components/panels/WeightsPanel'
import { SamplesPanel } from './components/panels/SamplesPanel'
import { GeometryPanel } from './components/panels/GeometryPanel'
import { ComparisonPanel } from './components/panels/ComparisonPanel'
import NetworkExplorer from './components/panels/NetworkExplorer'

// Panel configuration - makes it easy to add/remove panels
const AVAILABLE_PANELS = [
  { id: 'loss', name: 'Loss & Accuracy', component: LossPanel },
  { id: 'activations', name: 'Activations', component: ActivationsPanel },
  { id: 'gradients', name: 'Gradients', component: GradientsPanel },
  { id: 'weights', name: 'Weights', component: WeightsPanel },
  { id: 'samples', name: 'Samples', component: SamplesPanel },
  { id: 'geometry', name: 'Geometry', component: GeometryPanel },
  { id: 'comparison', name: 'Compare', component: ComparisonPanel },
  { id: 'network', name: 'Network', component: NetworkExplorer },
]

export default function App() {
  const { experiment, loading, error, isPlaying, nextStep, playbackSpeed } = useStore()
  const animationRef = useRef()
  
  // Panel visibility state
  const [visiblePanels, setVisiblePanels] = useState([
    'loss', 'activations', 'gradients', 'weights', 'samples', 'geometry'
  ])
  
  const togglePanel = (id) => {
    setVisiblePanels(prev => 
      prev.includes(id) 
        ? prev.filter(p => p !== id)
        : [...prev, id]
    )
  }
  
  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) {
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
      return
    }
    
    let lastTime = 0
    const interval = 1000 / (10 * playbackSpeed)
    
    const animate = (time) => {
      if (time - lastTime >= interval) {
        nextStep()
        lastTime = time
      }
      animationRef.current = requestAnimationFrame(animate)
    }
    
    animationRef.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(animationRef.current)
  }, [isPlaying, playbackSpeed, nextStep])
  
  return (
    <div className="min-h-screen bg-nn-bg text-nn-text flex flex-col">
      <Header />
      
      {!experiment ? (
        <FileLoader />
      ) : (
        <>
          <Timeline />
          
          {/* Panel toggles */}
          <div className="bg-nn-surface border-b border-nn-border px-4 py-2 flex items-center gap-2 overflow-x-auto">
            <span className="text-xs text-nn-text-dim whitespace-nowrap">Panels:</span>
            {AVAILABLE_PANELS.map(panel => (
              <button
                key={panel.id}
                onClick={() => togglePanel(panel.id)}
                className={`
                  px-2 py-1 text-xs rounded whitespace-nowrap transition-colors
                  ${visiblePanels.includes(panel.id)
                    ? 'bg-nn-accent/20 text-nn-accent border border-nn-accent/50'
                    : 'bg-nn-surface-2 text-nn-text-dim border border-transparent hover:border-nn-border'
                  }
                `}
              >
                {panel.name}
              </button>
            ))}
          </div>
          
          <main className="flex-1 p-4 overflow-auto">
            <PanelGrid>
              {AVAILABLE_PANELS
                .filter(panel => visiblePanels.includes(panel.id))
                .map(panel => {
                  const Component = panel.component
                  return <Component key={panel.id} />
                })
              }
            </PanelGrid>
          </main>
        </>
      )}
      
      {loading && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-nn-surface p-6 rounded-lg shadow-xl">
            <div className="animate-spin w-8 h-8 border-2 border-nn-accent border-t-transparent rounded-full mx-auto mb-3" />
            <p className="text-nn-text-dim">Loading experiment...</p>
          </div>
        </div>
      )}
      
      {error && (
        <div className="fixed bottom-4 right-4 bg-nn-error/20 border border-nn-error text-nn-error px-4 py-3 rounded-lg max-w-md">
          <div className="font-medium mb-1">Error</div>
          <div className="text-sm">{error}</div>
        </div>
      )}
      
      {/* Keyboard shortcut hints */}
      <div className="fixed bottom-4 left-4 text-xs text-nn-text-dim opacity-50 hover:opacity-100 transition-opacity">
        <kbd className="px-1 py-0.5 bg-nn-surface rounded">Space</kbd> Play/Pause
        <span className="mx-2">·</span>
        <kbd className="px-1 py-0.5 bg-nn-surface rounded">←</kbd>
        <kbd className="px-1 py-0.5 bg-nn-surface rounded ml-0.5">→</kbd> Step
        <span className="mx-2">·</span>
        <kbd className="px-1 py-0.5 bg-nn-surface rounded">Home</kbd>
        <kbd className="px-1 py-0.5 bg-nn-surface rounded ml-0.5">End</kbd> Jump
      </div>
    </div>
  )
}
