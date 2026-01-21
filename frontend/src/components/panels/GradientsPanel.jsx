/**
 * GradientsPanel - Display gradient flow and statistics
 * 
 * Shows:
 * - Global gradient norm over time
 * - Per-layer gradient norms
 * - Gradient statistics (mean, std, percentiles)
 */

import React, { useMemo, useState } from 'react'
import { useStore } from '../../stores/useStore'
import { Panel, PanelPlaceholder } from '../PanelGrid'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, BarChart, Bar, Cell } from 'recharts'

export function GradientsPanel() {
  const { experiment, currentStep } = useStore()
  const getCurrentGradients = useStore(state => state.getCurrentGradients)
  
  const [viewMode, setViewMode] = useState('global') // 'global', 'layers', 'flow'
  
  const gradients = getCurrentGradients()
  
  // Global gradient norm time series
  const globalNormSeries = useMemo(() => {
    if (!experiment?.history) return []
    return experiment.history
      .filter(h => h.gradients?.global_norm != null)
      .map(h => ({
        step: h.step,
        norm: h.gradients.global_norm,
      }))
  }, [experiment])
  
  // Per-layer gradient data at current step
  const layerData = useMemo(() => {
    if (!gradients?.layers) return []
    return Object.entries(gradients.layers)
      .filter(([name]) => !name.startsWith('act_')) // Exclude activation gradients
      .map(([name, data]) => ({
        name: name.split('.').pop(), // Short name
        fullName: name,
        norm: data.norm,
        mean: data.mean,
        std: data.std,
        min: data.min,
        max: data.max,
      }))
      .sort((a, b) => {
        // Sort by layer order (embed -> blocks -> head)
        const order = ['embed', 'blocks', 'norm', 'head']
        const aOrder = order.findIndex(o => a.fullName.includes(o))
        const bOrder = order.findIndex(o => b.fullName.includes(o))
        return aOrder - bOrder
      })
  }, [gradients])
  
  // Current global norm
  const currentGlobalNorm = gradients?.global_norm
  
  if (!globalNormSeries.length && !layerData.length) {
    return (
      <Panel title="Gradients">
        <PanelPlaceholder message="No gradient data available" />
      </Panel>
    )
  }
  
  return (
    <Panel 
      title="Gradients"
      minHeight="350px"
      headerRight={
        <div className="flex gap-1">
          {['global', 'layers', 'flow'].map(mode => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-2 py-0.5 text-xs rounded ${
                viewMode === mode 
                  ? 'bg-nn-accent text-white' 
                  : 'text-nn-text-dim hover:bg-nn-surface-2'
              }`}
            >
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
      }
    >
      {/* Current global norm */}
      <div className="flex items-center gap-4 mb-3 text-sm">
        <div>
          <span className="text-nn-text-dim">Global norm: </span>
          <span className="font-mono text-nn-accent">
            {currentGlobalNorm?.toExponential(3) ?? 'N/A'}
          </span>
        </div>
      </div>
      
      {viewMode === 'global' && (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={globalNormSeries} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
              <XAxis 
                dataKey="step" 
                tick={{ fill: '#8888a0', fontSize: 11 }}
                axisLine={{ stroke: '#2a2a3a' }}
              />
              <YAxis 
                tick={{ fill: '#8888a0', fontSize: 11 }}
                axisLine={{ stroke: '#2a2a3a' }}
                tickFormatter={(v) => v.toExponential(1)}
                width={55}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#1a1a25', 
                  border: '1px solid #2a2a3a',
                  borderRadius: '4px',
                  fontSize: '12px',
                }}
                formatter={(v) => [v.toExponential(4), 'Gradient Norm']}
              />
              <Line 
                type="monotone" 
                dataKey="norm" 
                stroke="#6366f1" 
                dot={false}
                strokeWidth={1.5}
              />
              <ReferenceLine 
                x={currentStep} 
                stroke="#8b5cf6" 
                strokeDasharray="3 3"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      
      {viewMode === 'layers' && layerData.length > 0 && (
        <div className="space-y-2">
          {layerData.map((layer) => (
            <div key={layer.fullName} className="flex items-center gap-2">
              <span className="w-24 text-xs font-mono text-nn-text-dim truncate" title={layer.fullName}>
                {layer.name}
              </span>
              <div className="flex-1 h-3 bg-nn-bg rounded overflow-hidden">
                <div 
                  className="h-full bg-nn-accent"
                  style={{ 
                    width: `${Math.min(100, (layer.norm / (layerData[0]?.norm || 1)) * 100)}%`,
                    opacity: 0.5 + 0.5 * (layer.norm / (layerData[0]?.norm || 1))
                  }}
                />
              </div>
              <span className="w-20 text-xs font-mono text-right">
                {layer.norm.toExponential(2)}
              </span>
            </div>
          ))}
        </div>
      )}
      
      {viewMode === 'flow' && layerData.length > 0 && (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart 
              data={layerData} 
              layout="vertical"
              margin={{ top: 5, right: 10, bottom: 5, left: 60 }}
            >
              <XAxis 
                type="number"
                tick={{ fill: '#8888a0', fontSize: 10 }}
                axisLine={{ stroke: '#2a2a3a' }}
                tickFormatter={(v) => v.toExponential(1)}
              />
              <YAxis 
                type="category"
                dataKey="name"
                tick={{ fill: '#8888a0', fontSize: 10 }}
                axisLine={{ stroke: '#2a2a3a' }}
                width={55}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#1a1a25', 
                  border: '1px solid #2a2a3a',
                  borderRadius: '4px',
                  fontSize: '11px',
                }}
                formatter={(v, name, props) => [
                  v.toExponential(4), 
                  `${props.payload.fullName}`
                ]}
              />
              <Bar dataKey="norm" radius={[0, 2, 2, 0]}>
                {layerData.map((entry, idx) => (
                  <Cell 
                    key={idx} 
                    fill={`hsl(${240 - idx * (120 / layerData.length)}, 70%, 60%)`}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="text-xs text-nn-text-dim text-center mt-1">
            Gradient norm per layer (flow visualization)
          </div>
        </div>
      )}
    </Panel>
  )
}
