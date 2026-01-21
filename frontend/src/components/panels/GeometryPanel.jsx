/**
 * GeometryPanel - Display pairwise distances between tracked samples
 * 
 * Shows:
 * - Distance matrices for each layer
 * - How representations cluster/separate during training
 * - Input vs hidden vs output space distances
 */

import React, { useMemo, useState } from 'react'
import { useStore } from '../../stores/useStore'
import { Panel, PanelPlaceholder } from '../PanelGrid'

// Color scale for distance visualization
const distanceToColor = (d, min, max) => {
  const t = max > min ? (d - min) / (max - min) : 0.5
  // Blue (close) -> White -> Red (far)
  if (t < 0.5) {
    const s = t * 2
    return `rgb(${Math.round(66 + s * 189)}, ${Math.round(99 + s * 156)}, ${Math.round(241 - s * 92)})`
  } else {
    const s = (t - 0.5) * 2
    return `rgb(${Math.round(255)}, ${Math.round(255 - s * 186)}, ${Math.round(149 - s * 81)})`
  }
}

export function GeometryPanel() {
  const { experiment, currentStep } = useStore()
  const getCurrentGeometry = useStore(state => state.getCurrentGeometry)
  
  const [selectedLayer, setSelectedLayer] = useState('input')
  const [normalize, setNormalize] = useState(false)
  
  const geometry = getCurrentGeometry()
  
  // Get available layers (input + activation layers)
  const availableLayers = useMemo(() => {
    if (!geometry) return ['input']
    const layers = ['input']
    if (geometry.layers) {
      layers.push(...Object.keys(geometry.layers))
    }
    return layers
  }, [geometry])
  
  // Get distance matrix for selected layer
  const distanceMatrix = useMemo(() => {
    if (!geometry) return null
    
    if (selectedLayer === 'input') {
      return geometry.input_distances
    }
    return geometry.layers?.[selectedLayer]?.pairwise_distances
  }, [geometry, selectedLayer])
  
  // Sample labels
  const sampleLabels = geometry?.sample_labels || []
  
  // Matrix statistics
  const matrixStats = useMemo(() => {
    if (!distanceMatrix) return null
    
    const values = distanceMatrix.flat().filter(v => v > 0) // Exclude diagonal zeros
    if (values.length === 0) return null
    
    const min = Math.min(...values)
    const max = Math.max(...values)
    const mean = values.reduce((a, b) => a + b, 0) / values.length
    
    return { min, max, mean }
  }, [distanceMatrix])
  
  // Initialize selected layer
  React.useEffect(() => {
    if (!availableLayers.includes(selectedLayer) && availableLayers.length > 0) {
      setSelectedLayer(availableLayers[0])
    }
  }, [availableLayers, selectedLayer])
  
  if (!distanceMatrix) {
    return (
      <Panel title="Pairwise Distances">
        <PanelPlaceholder message="No geometry data available (logged every N steps)" />
      </Panel>
    )
  }
  
  const n = distanceMatrix.length
  const cellSize = Math.min(32, Math.floor(280 / n))
  
  return (
    <Panel 
      title="Pairwise Distances"
      minHeight="400px"
      headerRight={
        <label className="flex items-center gap-1.5 text-xs text-nn-text-dim">
          <input
            type="checkbox"
            checked={normalize}
            onChange={(e) => setNormalize(e.target.checked)}
            className="accent-nn-accent"
          />
          Normalize
        </label>
      }
    >
      {/* Layer selector */}
      <div className="mb-3">
        <select
          value={selectedLayer}
          onChange={(e) => setSelectedLayer(e.target.value)}
          className="w-full bg-nn-surface-2 border border-nn-border rounded px-2 py-1 text-sm font-mono"
        >
          {availableLayers.map(name => (
            <option key={name} value={name}>
              {name === 'input' ? 'Input Space' : name}
            </option>
          ))}
        </select>
      </div>
      
      {/* Statistics */}
      {matrixStats && (
        <div className="grid grid-cols-3 gap-2 mb-3 text-xs">
          <div>
            <div className="text-nn-text-dim">Min</div>
            <div className="font-mono">{matrixStats.min.toFixed(3)}</div>
          </div>
          <div>
            <div className="text-nn-text-dim">Mean</div>
            <div className="font-mono">{matrixStats.mean.toFixed(3)}</div>
          </div>
          <div>
            <div className="text-nn-text-dim">Max</div>
            <div className="font-mono">{matrixStats.max.toFixed(3)}</div>
          </div>
        </div>
      )}
      
      {/* Distance matrix visualization */}
      <div className="flex justify-center">
        <div className="inline-block">
          {/* Column headers */}
          <div className="flex" style={{ marginLeft: cellSize + 4 }}>
            {sampleLabels.map((label, i) => (
              <div 
                key={i}
                className="text-center text-xs font-mono text-nn-text-dim"
                style={{ width: cellSize }}
              >
                {label}
              </div>
            ))}
          </div>
          
          {/* Matrix rows */}
          {distanceMatrix.map((row, i) => (
            <div key={i} className="flex items-center">
              {/* Row header */}
              <div 
                className="text-right text-xs font-mono text-nn-text-dim pr-1"
                style={{ width: cellSize }}
              >
                {sampleLabels[i]}
              </div>
              
              {/* Cells */}
              {row.map((d, j) => {
                const displayValue = normalize && matrixStats 
                  ? (d - matrixStats.min) / (matrixStats.max - matrixStats.min || 1)
                  : d
                const color = matrixStats 
                  ? distanceToColor(d, matrixStats.min, matrixStats.max)
                  : '#6366f1'
                
                return (
                  <div
                    key={j}
                    className="border border-nn-bg flex items-center justify-center text-xs font-mono"
                    style={{
                      width: cellSize,
                      height: cellSize,
                      backgroundColor: i === j ? '#1a1a25' : color,
                      color: i === j ? '#4a4a5a' : '#000',
                    }}
                    title={`Sample ${sampleLabels[i]} ↔ ${sampleLabels[j]}: ${d.toFixed(3)}`}
                  >
                    {cellSize >= 28 && (
                      <span style={{ fontSize: '9px' }}>
                        {d.toFixed(1)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      
      {/* Color scale legend */}
      <div className="mt-4 flex items-center justify-center gap-2 text-xs">
        <span className="text-nn-text-dim">Close</span>
        <div 
          className="w-32 h-3 rounded"
          style={{
            background: 'linear-gradient(to right, #6366f1, #ffffff, #ef4444)'
          }}
        />
        <span className="text-nn-text-dim">Far</span>
      </div>
      
      {/* Interpretation hint */}
      <div className="mt-2 text-xs text-nn-text-dim text-center">
        Same-class samples should cluster (show similar colors)
      </div>
    </Panel>
  )
}
