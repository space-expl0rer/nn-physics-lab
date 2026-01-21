/**
 * WeightsPanel - Display weight statistics and sentinel weight trajectories
 * 
 * Enhanced to show:
 * - Per-layer weight norms over time
 * - Sentinel weight trajectories with non-monotonic detection
 * - Pinnable weights for focused tracking
 * - Weight "personality" analysis (which weights change direction?)
 */

import React, { useMemo, useState, useCallback } from 'react'
import { useStore, usePinnedWeights } from '../../stores/useStore'
import { Panel, PanelPlaceholder } from '../PanelGrid'
import { 
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  ReferenceLine, Brush, Legend, ComposedChart, Area
} from 'recharts'
import { Pin, PinOff, TrendingUp, TrendingDown, Activity, Search, X } from 'lucide-react'

// Color palette for weight trajectories
const WEIGHT_COLORS = [
  '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899',
  '#f43f5e', '#ef4444', '#f97316', '#eab308', '#84cc16',
  '#22c55e', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6',
]

export function WeightsPanel() {
  const { experiment, currentStep, panelSettings, updatePanelSetting } = useStore()
  const getCurrentWeights = useStore(state => state.getCurrentWeights)
  const getSentinelTimeSeries = useStore(state => state.getSentinelTimeSeries)
  const findNonMonotonicWeights = useStore(state => state.findNonMonotonicWeights)
  const pinWeight = useStore(state => state.pinWeight)
  const unpinWeight = useStore(state => state.unpinWeight)
  const pinnedWeights = usePinnedWeights()
  
  const settings = panelSettings.weights
  
  const [viewMode, setViewMode] = useState('norms') // 'norms', 'sentinels', 'pinned', 'analysis'
  const [selectedLayer, setSelectedLayer] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [hoveredWeight, setHoveredWeight] = useState(null)
  
  const weights = getCurrentWeights()
  
  // Weight norms over time
  const normSeries = useMemo(() => {
    if (!experiment?.history) return {}
    
    const series = {}
    experiment.history.forEach(h => {
      if (h.weights?.layers) {
        Object.entries(h.weights.layers).forEach(([name, data]) => {
          if (!series[name]) series[name] = []
          series[name].push({ step: h.step, norm: data.norm, delta: data.delta_norm })
        })
      }
    })
    
    return series
  }, [experiment])
  
  // All sentinel trajectories for current layer
  const sentinelData = useMemo(() => {
    if (!selectedLayer || !experiment?.history) return []
    
    const stepsWithSentinels = experiment.history.filter(
      h => h.weights?.sentinels?.[selectedLayer]
    )
    if (stepsWithSentinels.length === 0) return []
    
    const numSentinels = stepsWithSentinels[0].weights.sentinels[selectedLayer].length
    
    // Build time series data for charting
    const chartData = stepsWithSentinels.map(h => {
      const point = { step: h.step }
      for (let i = 0; i < Math.min(numSentinels, settings.sentinelCount); i++) {
        point[`w${i}`] = h.weights.sentinels[selectedLayer][i]
      }
      return point
    })
    
    return chartData
  }, [selectedLayer, experiment, settings.sentinelCount])
  
  // Non-monotonic weights (direction changers)
  const nonMonotonicWeights = useMemo(() => {
    if (!selectedLayer) return []
    return findNonMonotonicWeights(selectedLayer, 2)
  }, [selectedLayer, findNonMonotonicWeights])
  
  // Pinned weight trajectories
  const pinnedData = useMemo(() => {
    if (pinnedWeights.length === 0) return []
    
    const allSteps = new Set()
    const seriesByWeight = {}
    
    pinnedWeights.forEach(pw => {
      const series = getSentinelTimeSeries(pw.layer, pw.index)
      seriesByWeight[`${pw.layer}:${pw.index}`] = series
      series.forEach(s => allSteps.add(s.step))
    })
    
    // Merge into chart format
    const sortedSteps = Array.from(allSteps).sort((a, b) => a - b)
    return sortedSteps.map(step => {
      const point = { step }
      pinnedWeights.forEach(pw => {
        const key = `${pw.layer}:${pw.index}`
        const stepData = seriesByWeight[key]?.find(s => s.step === step)
        point[key] = stepData?.value
      })
      return point
    })
  }, [pinnedWeights, getSentinelTimeSeries])
  
  const layerNames = Object.keys(normSeries)
  const sentinelLayers = experiment?.sentinelLayers || []
  
  // Initialize selected layer
  React.useEffect(() => {
    if (!selectedLayer && sentinelLayers.length > 0) {
      setSelectedLayer(sentinelLayers[0])
    } else if (!selectedLayer && layerNames.length > 0) {
      setSelectedLayer(layerNames[0])
    }
  }, [layerNames, sentinelLayers, selectedLayer])
  
  // Handle pinning a weight
  const handlePinWeight = useCallback((weightIdx) => {
    if (!selectedLayer) return
    const label = `${selectedLayer.split('.').pop()}[${weightIdx}]`
    pinWeight(selectedLayer, weightIdx, label)
  }, [selectedLayer, pinWeight])
  
  const handleUnpinWeight = useCallback((layer, index) => {
    unpinWeight(layer, index)
  }, [unpinWeight])
  
  // Current weight stats
  const currentStats = weights?.layers || {}
  
  if (!layerNames.length) {
    return (
      <Panel title="Weights">
        <PanelPlaceholder message="No weight data available" />
      </Panel>
    )
  }
  
  return (
    <Panel 
      title="Weight Dynamics"
      minHeight="450px"
      headerRight={
        <div className="flex items-center gap-2">
          {pinnedWeights.length > 0 && (
            <span className="text-xs text-nn-accent">
              <Pin className="w-3 h-3 inline mr-1" />
              {pinnedWeights.length} pinned
            </span>
          )}
          <div className="flex gap-0.5">
            {['norms', 'sentinels', 'pinned', 'analysis'].map(mode => (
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
        </div>
      }
    >
      {/* Layer selector (for most views) */}
      {viewMode !== 'pinned' && (
        <div className="mb-3">
          <select
            value={selectedLayer || ''}
            onChange={(e) => setSelectedLayer(e.target.value)}
            className="w-full bg-nn-surface-2 border border-nn-border rounded px-2 py-1.5 text-sm font-mono"
          >
            {(viewMode === 'sentinels' || viewMode === 'analysis' ? sentinelLayers : layerNames).map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
      )}
      
      {/* Current stats */}
      {viewMode !== 'pinned' && currentStats[selectedLayer] && (
        <div className="grid grid-cols-4 gap-2 mb-3 text-xs">
          <div>
            <div className="text-nn-text-dim">Norm</div>
            <div className="font-mono">{currentStats[selectedLayer].norm?.toFixed(4)}</div>
          </div>
          <div>
            <div className="text-nn-text-dim">Mean</div>
            <div className="font-mono">{currentStats[selectedLayer].mean?.toExponential(2)}</div>
          </div>
          <div>
            <div className="text-nn-text-dim">Std</div>
            <div className="font-mono">{currentStats[selectedLayer].std?.toExponential(2)}</div>
          </div>
          {currentStats[selectedLayer].delta_norm != null && (
            <div>
              <div className="text-nn-text-dim">Δ Norm</div>
              <div className="font-mono">{currentStats[selectedLayer].delta_norm?.toExponential(2)}</div>
            </div>
          )}
        </div>
      )}
      
      {/* === NORMS VIEW === */}
      {viewMode === 'norms' && selectedLayer && normSeries[selectedLayer] && (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={normSeries[selectedLayer]} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
              <XAxis 
                dataKey="step" 
                tick={{ fill: '#8888a0', fontSize: 11 }}
                axisLine={{ stroke: '#2a2a3a' }}
              />
              <YAxis 
                tick={{ fill: '#8888a0', fontSize: 11 }}
                axisLine={{ stroke: '#2a2a3a' }}
                tickFormatter={(v) => v.toFixed(2)}
                width={45}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#1a1a25', 
                  border: '1px solid #2a2a3a',
                  borderRadius: '4px',
                  fontSize: '12px',
                }}
                formatter={(v, name) => [v?.toFixed(6), name === 'norm' ? 'Weight Norm' : 'Δ Norm']}
              />
              <Area 
                type="monotone" 
                dataKey="norm" 
                stroke="#8b5cf6" 
                fill="#8b5cf6"
                fillOpacity={0.1}
                strokeWidth={2}
              />
              <ReferenceLine x={currentStep} stroke="#6366f1" strokeDasharray="3 3" />
              <Brush 
                dataKey="step" 
                height={20} 
                stroke="#2a2a3a"
                fill="#12121a"
                travellerWidth={8}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      
      {/* === SENTINELS VIEW === */}
      {viewMode === 'sentinels' && sentinelData.length > 0 && (
        <>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sentinelData} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                <XAxis 
                  dataKey="step" 
                  tick={{ fill: '#8888a0', fontSize: 11 }}
                  axisLine={{ stroke: '#2a2a3a' }}
                />
                <YAxis 
                  tick={{ fill: '#8888a0', fontSize: 11 }}
                  axisLine={{ stroke: '#2a2a3a' }}
                  tickFormatter={(v) => v?.toFixed(2)}
                  width={45}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#1a1a25', 
                    border: '1px solid #2a2a3a',
                    borderRadius: '4px',
                    fontSize: '11px',
                  }}
                />
                {Array.from({ length: Math.min(settings.sentinelCount, 20) }).map((_, idx) => (
                  <Line 
                    key={idx}
                    type="monotone" 
                    dataKey={`w${idx}`} 
                    stroke={WEIGHT_COLORS[idx % WEIGHT_COLORS.length]}
                    dot={false}
                    strokeWidth={hoveredWeight === idx ? 2.5 : 1}
                    opacity={hoveredWeight === null || hoveredWeight === idx ? 0.8 : 0.2}
                    name={`w${idx}`}
                    onMouseEnter={() => setHoveredWeight(idx)}
                    onMouseLeave={() => setHoveredWeight(null)}
                  />
                ))}
                <ReferenceLine x={currentStep} stroke="#6366f1" strokeDasharray="3 3" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          
          {/* Sentinel selector with pin buttons */}
          <div className="mt-3 flex flex-wrap gap-1">
            {Array.from({ length: Math.min(settings.sentinelCount, 20) }).map((_, idx) => {
              const isPinned = pinnedWeights.some(
                pw => pw.layer === selectedLayer && pw.index === idx
              )
              return (
                <button
                  key={idx}
                  onClick={() => isPinned ? handleUnpinWeight(selectedLayer, idx) : handlePinWeight(idx)}
                  onMouseEnter={() => setHoveredWeight(idx)}
                  onMouseLeave={() => setHoveredWeight(null)}
                  className={`
                    group px-1.5 py-0.5 text-xs rounded flex items-center gap-1
                    ${isPinned 
                      ? 'bg-nn-accent/20 border border-nn-accent' 
                      : 'bg-nn-surface-2 border border-transparent hover:border-nn-border'
                    }
                  `}
                  style={{ color: WEIGHT_COLORS[idx % WEIGHT_COLORS.length] }}
                >
                  <span className="font-mono">w{idx}</span>
                  {isPinned ? (
                    <PinOff className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                  ) : (
                    <Pin className="w-3 h-3 opacity-0 group-hover:opacity-50" />
                  )}
                </button>
              )
            })}
          </div>
          
          <div className="mt-2 text-xs text-nn-text-dim text-center">
            Click weights to pin • Showing {Math.min(settings.sentinelCount, 20)} of {sentinelData.length > 0 ? Object.keys(sentinelData[0]).length - 1 : 0} sentinels
          </div>
        </>
      )}
      
      {/* === PINNED VIEW === */}
      {viewMode === 'pinned' && (
        <>
          {pinnedWeights.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-nn-text-dim text-sm">
              <div className="text-center">
                <Pin className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No weights pinned yet</p>
                <p className="text-xs mt-1">Go to Sentinels view and click weights to pin them</p>
              </div>
            </div>
          ) : (
            <>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={pinnedData} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                    <XAxis 
                      dataKey="step" 
                      tick={{ fill: '#8888a0', fontSize: 11 }}
                      axisLine={{ stroke: '#2a2a3a' }}
                    />
                    <YAxis 
                      tick={{ fill: '#8888a0', fontSize: 11 }}
                      axisLine={{ stroke: '#2a2a3a' }}
                      tickFormatter={(v) => v?.toFixed(2)}
                      width={45}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#1a1a25', 
                        border: '1px solid #2a2a3a',
                        borderRadius: '4px',
                        fontSize: '11px',
                      }}
                    />
                    <Legend 
                      wrapperStyle={{ fontSize: '10px' }}
                      formatter={(value) => {
                        const pw = pinnedWeights.find(p => `${p.layer}:${p.index}` === value)
                        return pw?.label || value
                      }}
                    />
                    {pinnedWeights.map((pw, idx) => (
                      <Line 
                        key={`${pw.layer}:${pw.index}`}
                        type="monotone" 
                        dataKey={`${pw.layer}:${pw.index}`} 
                        stroke={WEIGHT_COLORS[idx % WEIGHT_COLORS.length]}
                        dot={false}
                        strokeWidth={2}
                        name={`${pw.layer}:${pw.index}`}
                      />
                    ))}
                    <ReferenceLine x={currentStep} stroke="#6366f1" strokeDasharray="3 3" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              
              {/* Pinned weight list */}
              <div className="mt-3 space-y-1">
                {pinnedWeights.map((pw, idx) => (
                  <div 
                    key={`${pw.layer}:${pw.index}`}
                    className="flex items-center justify-between px-2 py-1 bg-nn-surface-2 rounded text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded"
                        style={{ backgroundColor: WEIGHT_COLORS[idx % WEIGHT_COLORS.length] }}
                      />
                      <span className="font-mono">{pw.label || `${pw.layer}[${pw.index}]`}</span>
                    </div>
                    <button
                      onClick={() => handleUnpinWeight(pw.layer, pw.index)}
                      className="text-nn-text-dim hover:text-nn-error"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
      
      {/* === ANALYSIS VIEW === */}
      {viewMode === 'analysis' && selectedLayer && (
        <div className="space-y-4">
          <div className="bg-nn-bg rounded p-3">
            <div className="flex items-center gap-2 mb-2">
              <Activity className="w-4 h-4 text-nn-accent" />
              <span className="font-medium text-sm">Non-Monotonic Weights</span>
            </div>
            <p className="text-xs text-nn-text-dim mb-3">
              Weights that change direction during training (go down then up, or vice versa).
              This can indicate the network "changing its mind" about feature importance.
            </p>
            
            {nonMonotonicWeights.length === 0 ? (
              <p className="text-xs text-nn-text-dim">
                No significantly non-monotonic weights detected in this layer.
              </p>
            ) : (
              <div className="space-y-2">
                {nonMonotonicWeights.slice(0, 10).map((w, idx) => {
                  const isPinned = pinnedWeights.some(
                    pw => pw.layer === selectedLayer && pw.index === w.index
                  )
                  const trend = w.endValue > w.startValue ? 'up' : 'down'
                  
                  return (
                    <div 
                      key={w.index}
                      className="flex items-center gap-2 p-2 bg-nn-surface rounded"
                    >
                      <button
                        onClick={() => isPinned 
                          ? handleUnpinWeight(selectedLayer, w.index)
                          : handlePinWeight(w.index)
                        }
                        className={`p-1 rounded ${isPinned ? 'bg-nn-accent text-white' : 'hover:bg-nn-surface-2'}`}
                      >
                        {isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                      </button>
                      
                      <span className="font-mono text-xs w-12">w{w.index}</span>
                      
                      <div className="flex items-center gap-1 text-xs">
                        {trend === 'up' ? (
                          <TrendingUp className="w-3 h-3 text-nn-success" />
                        ) : (
                          <TrendingDown className="w-3 h-3 text-nn-error" />
                        )}
                        <span className="text-nn-text-dim">
                          {w.directionChanges} turns
                        </span>
                      </div>
                      
                      {/* Mini sparkline */}
                      <div className="flex-1 h-6 flex items-end gap-px">
                        {w.trajectory.filter((_, i) => i % Math.ceil(w.trajectory.length / 30) === 0).map((v, i) => {
                          const normalized = (v - w.minValue) / (w.maxValue - w.minValue || 1)
                          return (
                            <div 
                              key={i}
                              className="flex-1 bg-nn-accent/60 rounded-t"
                              style={{ height: `${Math.max(2, normalized * 100)}%` }}
                            />
                          )
                        })}
                      </div>
                      
                      <div className="text-xs text-nn-text-dim font-mono">
                        {w.startValue.toFixed(2)} → {w.endValue.toFixed(2)}
                      </div>
                    </div>
                  )
                })}
                
                {nonMonotonicWeights.length > 10 && (
                  <p className="text-xs text-nn-text-dim text-center">
                    +{nonMonotonicWeights.length - 10} more weights with direction changes
                  </p>
                )}
              </div>
            )}
          </div>
          
          {/* Summary statistics */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-nn-surface-2 rounded p-2 text-center">
              <div className="text-nn-text-dim">Total Sentinels</div>
              <div className="font-mono text-lg">
                {sentinelData.length > 0 ? Object.keys(sentinelData[0]).length - 1 : 0}
              </div>
            </div>
            <div className="bg-nn-surface-2 rounded p-2 text-center">
              <div className="text-nn-text-dim">Non-Monotonic</div>
              <div className="font-mono text-lg text-nn-warning">
                {nonMonotonicWeights.length}
              </div>
            </div>
            <div className="bg-nn-surface-2 rounded p-2 text-center">
              <div className="text-nn-text-dim">Avg Direction Changes</div>
              <div className="font-mono text-lg">
                {nonMonotonicWeights.length > 0 
                  ? (nonMonotonicWeights.reduce((a, b) => a + b.directionChanges, 0) / nonMonotonicWeights.length).toFixed(1)
                  : '0'}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Sentinel count control */}
      {(viewMode === 'sentinels' || viewMode === 'analysis') && (
        <div className="mt-3 flex items-center gap-2 text-xs">
          <span className="text-nn-text-dim">Show:</span>
          <input
            type="range"
            min={5}
            max={50}
            value={settings.sentinelCount}
            onChange={(e) => updatePanelSetting('weights', 'sentinelCount', parseInt(e.target.value))}
            className="flex-1"
          />
          <span className="font-mono w-8">{settings.sentinelCount}</span>
        </div>
      )}
    </Panel>
  )
}
