/**
 * Timeline - Video-like scrubber for navigating through training steps
 */

import React, { useCallback } from 'react'
import { useStore, useTimeline } from '../stores/useStore'
import { Play, Pause, SkipBack, SkipForward, ChevronsLeft, ChevronsRight } from 'lucide-react'

export function Timeline() {
  const { step, max, playing, setStep, next, prev, toggle } = useTimeline()
  const { experiment, playbackSpeed, setPlaybackSpeed } = useStore()
  
  if (!experiment) return null
  
  const steps = experiment.steps || []
  const currentIdx = steps.indexOf(step)
  const progress = steps.length > 1 ? currentIdx / (steps.length - 1) : 0
  
  // Jump to start/end
  const goToStart = () => setStep(steps[0])
  const goToEnd = () => setStep(steps[steps.length - 1])
  
  // Keyboard shortcuts
  const handleKeyDown = useCallback((e) => {
    if (e.target.tagName === 'INPUT') return
    switch (e.key) {
      case ' ':
        e.preventDefault()
        toggle()
        break
      case 'ArrowLeft':
        prev()
        break
      case 'ArrowRight':
        next()
        break
      case 'Home':
        goToStart()
        break
      case 'End':
        goToEnd()
        break
    }
  }, [toggle, prev, next])
  
  React.useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])
  
  return (
    <div className="bg-nn-surface border-b border-nn-border px-4 py-3">
      <div className="flex items-center gap-4">
        {/* Transport controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={goToStart}
            className="p-1.5 hover:bg-nn-surface-2 rounded text-nn-text-dim hover:text-nn-text"
            title="Go to start (Home)"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          
          <button
            onClick={prev}
            className="p-1.5 hover:bg-nn-surface-2 rounded text-nn-text-dim hover:text-nn-text"
            title="Previous step (←)"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          
          <button
            onClick={toggle}
            className="p-2 bg-nn-accent hover:bg-nn-accent/80 rounded-full text-white mx-1"
            title="Play/Pause (Space)"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          
          <button
            onClick={next}
            className="p-1.5 hover:bg-nn-surface-2 rounded text-nn-text-dim hover:text-nn-text"
            title="Next step (→)"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          
          <button
            onClick={goToEnd}
            className="p-1.5 hover:bg-nn-surface-2 rounded text-nn-text-dim hover:text-nn-text"
            title="Go to end (End)"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
        
        {/* Step display */}
        <div className="font-mono text-sm">
          <span className="text-nn-accent">{step}</span>
          <span className="text-nn-text-dim"> / {max}</span>
        </div>
        
        {/* Timeline slider */}
        <div className="flex-1 relative">
          <input
            type="range"
            min={0}
            max={steps.length - 1}
            value={currentIdx >= 0 ? currentIdx : 0}
            onChange={(e) => setStep(steps[parseInt(e.target.value)])}
            className="w-full"
          />
          {/* Progress indicator */}
          <div 
            className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-nn-accent/30 rounded pointer-events-none"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        
        {/* Speed control */}
        <div className="flex items-center gap-2 text-sm">
          <span className="text-nn-text-dim">Speed:</span>
          <select
            value={playbackSpeed}
            onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
            className="bg-nn-surface-2 border border-nn-border rounded px-2 py-1 text-sm"
          >
            <option value={0.25}>0.25×</option>
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={5}>5×</option>
            <option value={10}>10×</option>
          </select>
        </div>
      </div>
    </div>
  )
}
