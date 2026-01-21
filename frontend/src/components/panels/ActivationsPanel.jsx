/**
 * ActivationsPanel - Display activation frequencies and norms per layer
 * 
 * Enhanced with:
 * - Per-layer activation statistics
 * - Per-neuron activation frequencies (sortable, filterable)
 * - Dead/saturated neuron detection
 * - Interactive neuron selection
 * - Activation norm distributions
 */

import React, { useMemo, useState, useCallback } from 'react'
import { useStore } from '../../stores/useStore'
import { Panel, PanelPlaceholder } from '../PanelGrid'
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  LineChart, Line, ReferenceLine, ComposedChart, Area
} from 'recharts'
import { 
  ChevronDown, ChevronRight, Filter, ArrowUpDown, 
  Eye, EyeOff, AlertTriangle, Zap, Search
} from 'lucide-react'

export function ActivationsPanel() {
  const { experiment, currentStep, panelSettings, updatePanelSetting } = useStore()
  const getCurrentActivations = useStore(state => state.getCurrentActivations)
  
  const settings = panelSettings.activations
  
  const [selectedLayer, setSelectedLayer] = useState(null)
  const [sortBy, setSortBy] = useState('index') // 'index', 'frequency', 'norm'
  const [sortDir, setSortDir] = useState('asc')
  const [filterDead, setFilterDead] = useState(false)
  const [filterSaturated, setFilterSaturated] = useState(false)
  const [expandedLayers, setExpandedLayers] = useState(new Set())
  const [searchNeuron, setSearchNeuron] = useState('')
  const [viewMode, setViewMode] = useState('layers') // 'layers', 'timeline', 'distribution'
  
  const activations = getCurrentActivations()
  
  // Layer statistics at current step
  const layerStats = useMemo(() => {
    if (!activations?.layers) return []
    
    return Object.entries(activations.layers).map(([name, data]) => ({
      name,
      shortName: name.split('.').pop(),
      mean: data.mean,
      std: data.std,
      min: data.min,
      max: data.max,
      deadFraction: data.dead_fraction,
      saturatedFraction: data.saturated_fraction,
      normMean: data.norm_mean,
      normStd: data.norm_std,
      frequencies: data.activation_frequencies || [],
      shape: data.shape,
    })).sort((a, b) => {
      // Sort by layer order (embed -> blocks -> head)
      const order = ['embed', 'blocks.0', 'blocks.1', 'blocks.2', 'blocks.3', 'norm', 'head']
      const getOrder = (name) => {
        for (let i = 0; i < order.length; i++) {
          if (name.includes(order[i])) return i
        }
        return order.length
      }
      return getOrder(a.name) - getOrder(b.name)
    })
  }, [activations])
  
  // Per-neuron data for selected layer
  const neuronData = useMemo(() => {
    if (!selectedLayer) return []
    const layer = layerStats.find(l => l.name === selectedLayer)
    if (!layer?.frequencies) return []
    
    let neurons = layer.frequencies.map((freq, idx) => ({
      index: idx,
      frequency: freq,
      isActive: freq > 0,
      isDead: freq === 0,
      isSaturated: freq >= 0.99,
    }))
    
    // Filter
    if (filterDead) {
      neurons = neurons.filter(n => !n.isDead)
    }
    if (filterSaturated) {
      neurons = neurons.filter(n => !n.isSaturated)
    }
    
    // Search
    if (searchNeuron) {
      const searchNum = parseInt(searchNeuron)
      if (!isNaN(searchNum)) {
        neurons = neurons.filter(n => n.index.toString().includes(searchNeuron))
      }
    }
    
    // Sort
    neurons.sort((a, b) => {
      let cmp = 0
      switch (sortBy) {
        case 'frequency':
          cmp = a.frequency - b.frequency
          break
        case 'index':
        default:
          cmp = a.index - b.index
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
    
    return neurons
  }, [selectedLayer, layerStats, sortBy, sortDir, filterDead, filterSaturated, searchNeuron])
  
  // Activation norm time series for selected layer
  const normTimeSeries = useMemo(() => {
    if (!selectedLayer || !experiment?.history) return []
    
    return experiment.history
      .filter(h => h.activations?.layers?.[selectedLayer])
      .map(h => ({
        step: h.step,
        normMean: h.activations.layers[selectedLayer].norm_mean,
        normStd: h.activations.layers[selectedLayer].norm_std,
        deadFraction: h.activations.layers[selectedLayer].dead_fraction,
      }))
  }, [selectedLayer, experiment])
  
  const toggleLayer = useCallback((name) => {
    setExpandedLayers(prev => {
      const next = new Set(prev)
      if (next.has(name)) {
        next.delete(name)
        if (selectedLayer === name) setSelectedLayer(null)
      } else {
        next.add(name)
        setSelectedLayer(name)
      }
      return next
    })
  }, [selectedLayer])
  
  const toggleSort = useCallback((field) => {
    if (sortBy === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortDir(field === 'frequency' ? 'desc' : 'asc')
    }
  }, [sortBy])
  
  // Initialize selected layer
  React.useEffect(() => {
    if (!selectedLayer && layerStats.length > 0) {
      const first = layerStats[0].name
      setSelectedLayer(first)
      setExpandedLayers(new Set([first]))
    }
  }, [layerStats, selectedLayer])
  
  if (!layerStats.length) {
    return (
      <Panel title="Activations">
        <PanelPlaceholder message="No activation data available" />
      </Panel>
    )
  }
  
  const currentLayer = layerStats.find(l => l.name === selectedLayer)
  
  return (
    <Panel 
      title="Activation Analysis"
      minHeight="450px"
      headerRight={
        <div className="flex items-center gap-2">
          <div className="flex gap-0.5">
            {['layers', 'timeline', 'distribution'].map(mode => (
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
      {/* Layer selector */}
      <div className="mb-3">
        <select
          value={selectedLayer || ''}
          onChange={(e) => {
            setSelectedLayer(e.target.value)
            setExpandedLayers(new Set([e.target.value]))
          }}
          className="w-full bg-nn-surface-2 border border-nn-border rounded px-2 py-1.5 text-sm font-mono"
        >
          {layerStats.map(layer => (
            <option key={layer.name} value={layer.name}>
              {layer.name} ({layer.frequencies.length} neurons)
            </option>
          ))}
        </select>
      </div>
      
      {/* Current layer stats */}
      {currentLayer && (
        <div className="grid grid-cols-5 gap-2 mb-3 text-xs">
          <div className="bg-nn-surface-2 rounded p-2">
            <div className="text-nn-text-dim">Mean</div>
            <div className="font-mono">{currentLayer.mean?.toFixed(4)}</div>
          </div>
          <div className="bg-nn-surface-2 rounded p-2">
            <div className="text-nn-text-dim">Std</div>
            <div className="font-mono">{currentLayer.std?.toFixed(4)}</div>
          </div>
          <div className="bg-nn-surface-2 rounded p-2">
            <div className="text-nn-text-dim">Norm μ</div>
            <div className="font-mono">{currentLayer.normMean?.toFixed(3)}</div>
          </div>
          <div className={`bg-nn-surface-2 rounded p-2 ${currentLayer.deadFraction > 0.3 ? 'ring-1 ring-nn-warning' : ''}`}>
            <div className="text-nn-text-dim flex items-center gap-1">
              Dead
              {currentLayer.deadFraction > 0.3 && <AlertTriangle className="w-3 h-3 text-nn-warning" />}
            </div>
            <div className="font-mono">{(currentLayer.deadFraction * 100).toFixed(1)}%</div>
          </div>
          <div className={`bg-nn-surface-2 rounded p-2 ${currentLayer.saturatedFraction > 0.3 ? 'ring-1 ring-nn-error' : ''}`}>
            <div className="text-nn-text-dim flex items-center gap-1">
              Saturated
              {currentLayer.saturatedFraction > 0.3 && <Zap className="w-3 h-3 text-nn-error" />}
            </div>
            <div className="font-mono">{(currentLayer.saturatedFraction * 100).toFixed(1)}%</div>
          </div>
        </div>
      )}
      
      {/* === LAYERS VIEW === */}
      {viewMode === 'layers' && (
        <>
          {/* Filters and sorting */}
          <div className="flex items-center gap-3 mb-3">
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => setFilterDead(!filterDead)}
                className={`flex items-center gap-1 px-2 py-1 rounded ${
                  filterDead ? 'bg-nn-warning/20 text-nn-warning' : 'bg-nn-surface-2 text-nn-text-dim'
                }`}
              >
                {filterDead ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                Hide dead
              </button>
              <button
                onClick={() => setFilterSaturated(!filterSaturated)}
                className={`flex items-center gap-1 px-2 py-1 rounded ${
                  filterSaturated ? 'bg-nn-error/20 text-nn-error' : 'bg-nn-surface-2 text-nn-text-dim'
                }`}
              >
                {filterSaturated ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                Hide saturated
              </button>
            </div>
            
            <div className="flex items-center gap-1 text-xs">
              <span className="text-nn-text-dim">Sort:</span>
              <button
                onClick={() => toggleSort('index')}
                className={`px-2 py-1 rounded ${sortBy === 'index' ? 'bg-nn-accent/20 text-nn-accent' : 'bg-nn-surface-2'}`}
              >
                Index {sortBy === 'index' && (sortDir === 'asc' ? '↑' : '↓')}
              </button>
              <button
                onClick={() => toggleSort('frequency')}
                className={`px-2 py-1 rounded ${sortBy === 'frequency' ? 'bg-nn-accent/20 text-nn-accent' : 'bg-nn-surface-2'}`}
              >
                Freq {sortBy === 'frequency' && (sortDir === 'asc' ? '↑' : '↓')}
              </button>
            </div>
            
            <div className="flex-1 relative">
              <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-nn-text-dim" />
              <input
                type="text"
                placeholder="Search neuron..."
                value={searchNeuron}
                onChange={(e) => setSearchNeuron(e.target.value)}
                className="w-full bg-nn-surface-2 border border-nn-border rounded px-2 py-1 pl-7 text-xs"
              />
            </div>
          </div>
          
          {/* Neuron frequency bars */}
          {neuronData.length > 0 && neuronData.length <= 500 ? (
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={neuronData.slice(0, 200)} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <XAxis dataKey="index" hide />
                  <YAxis domain={[0, 1]} hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1a1a25',
                      border: '1px solid #2a2a3a',
                      borderRadius: '4px',
                      fontSize: '11px',
                    }}
                    formatter={(v) => [(v * 100).toFixed(1) + '%', 'Activation Rate']}
                    labelFormatter={(idx) => `Neuron ${neuronData[idx]?.index}`}
                  />
                  <Bar dataKey="frequency" radius={[1, 1, 0, 0]}>
                    {neuronData.slice(0, 200).map((entry, idx) => (
                      <Cell 
                        key={idx} 
                        fill={
                          entry.isDead ? '#4a4a5a' :
                          entry.isSaturated ? '#ef4444' :
                          entry.frequency < 0.1 ? '#eab308' :
                          '#6366f1'
                        } 
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="text-xs text-nn-text-dim text-center mt-1">
                Showing {Math.min(200, neuronData.length)} of {currentLayer?.frequencies.length} neurons
                {neuronData.length > 200 && ' (first 200)'}
              </div>
            </div>
          ) : neuronData.length > 500 ? (
            <div className="h-36 flex items-center justify-center text-nn-text-dim text-sm">
              {currentLayer?.frequencies.length} neurons - too many to display individually
            </div>
          ) : (
            <div className="h-36 flex items-center justify-center text-nn-text-dim text-sm">
              No neurons match filters
            </div>
          )}
          
          {/* Legend */}
          <div className="flex items-center justify-center gap-4 mt-2 text-xs">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-nn-accent" />
              <span className="text-nn-text-dim">Active</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-nn-warning" />
              <span className="text-nn-text-dim">Low (&lt;10%)</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-[#4a4a5a]" />
              <span className="text-nn-text-dim">Dead (0%)</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded bg-nn-error" />
              <span className="text-nn-text-dim">Saturated (&gt;99%)</span>
            </div>
          </div>
        </>
      )}
      
      {/* === TIMELINE VIEW === */}
      {viewMode === 'timeline' && normTimeSeries.length > 0 && (
        <div className="space-y-4">
          <div className="h-36">
            <div className="text-xs text-nn-text-dim mb-1">Activation Norm (mean ± std)</div>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={normTimeSeries} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                <XAxis 
                  dataKey="step" 
                  tick={{ fill: '#8888a0', fontSize: 11 }}
                  axisLine={{ stroke: '#2a2a3a' }}
                />
                <YAxis 
                  tick={{ fill: '#8888a0', fontSize: 11 }}
                  axisLine={{ stroke: '#2a2a3a' }}
                  tickFormatter={(v) => v.toFixed(1)}
                  width={35}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#1a1a25', 
                    border: '1px solid #2a2a3a',
                    borderRadius: '4px',
                    fontSize: '11px',
                  }}
                />
                <Area 
                  type="monotone" 
                  dataKey="normMean" 
                  stroke="#6366f1" 
                  fill="#6366f1"
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
                <ReferenceLine x={currentStep} stroke="#8b5cf6" strokeDasharray="3 3" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          
          <div className="h-28">
            <div className="text-xs text-nn-text-dim mb-1">Dead Neuron Fraction</div>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={normTimeSeries} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                <XAxis 
                  dataKey="step" 
                  tick={{ fill: '#8888a0', fontSize: 11 }}
                  axisLine={{ stroke: '#2a2a3a' }}
                />
                <YAxis 
                  domain={[0, 1]}
                  tick={{ fill: '#8888a0', fontSize: 11 }}
                  axisLine={{ stroke: '#2a2a3a' }}
                  tickFormatter={(v) => `${(v*100).toFixed(0)}%`}
                  width={40}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#1a1a25', 
                    border: '1px solid #2a2a3a',
                    borderRadius: '4px',
                    fontSize: '11px',
                  }}
                  formatter={(v) => [`${(v*100).toFixed(1)}%`, 'Dead']}
                />
                <Line 
                  type="monotone" 
                  dataKey="deadFraction" 
                  stroke="#eab308" 
                  dot={false}
                  strokeWidth={2}
                />
                <ReferenceLine x={currentStep} stroke="#8b5cf6" strokeDasharray="3 3" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      
      {/* === DISTRIBUTION VIEW === */}
      {viewMode === 'distribution' && currentLayer && (
        <div className="space-y-3">
          {/* Frequency distribution histogram */}
          <div>
            <div className="text-xs text-nn-text-dim mb-1">Activation Frequency Distribution</div>
            <FrequencyHistogram frequencies={currentLayer.frequencies} />
          </div>
          
          {/* Summary stats */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-nn-surface-2 rounded p-2 text-center">
              <div className="text-nn-text-dim">Always Active</div>
              <div className="font-mono text-lg">
                {currentLayer.frequencies.filter(f => f >= 0.99).length}
              </div>
              <div className="text-nn-text-dim">
                ({((currentLayer.frequencies.filter(f => f >= 0.99).length / currentLayer.frequencies.length) * 100).toFixed(1)}%)
              </div>
            </div>
            <div className="bg-nn-surface-2 rounded p-2 text-center">
              <div className="text-nn-text-dim">Selective (10-90%)</div>
              <div className="font-mono text-lg text-nn-success">
                {currentLayer.frequencies.filter(f => f >= 0.1 && f < 0.9).length}
              </div>
              <div className="text-nn-text-dim">
                ({((currentLayer.frequencies.filter(f => f >= 0.1 && f < 0.9).length / currentLayer.frequencies.length) * 100).toFixed(1)}%)
              </div>
            </div>
            <div className="bg-nn-surface-2 rounded p-2 text-center">
              <div className="text-nn-text-dim">Never Active</div>
              <div className="font-mono text-lg text-nn-warning">
                {currentLayer.frequencies.filter(f => f === 0).length}
              </div>
              <div className="text-nn-text-dim">
                ({((currentLayer.frequencies.filter(f => f === 0).length / currentLayer.frequencies.length) * 100).toFixed(1)}%)
              </div>
            </div>
          </div>
        </div>
      )}
    </Panel>
  )
}

// Helper component for frequency histogram
function FrequencyHistogram({ frequencies }) {
  const histogramData = useMemo(() => {
    const bins = Array(10).fill(0)
    frequencies.forEach(f => {
      const binIdx = Math.min(9, Math.floor(f * 10))
      bins[binIdx]++
    })
    return bins.map((count, idx) => ({
      range: `${idx * 10}-${(idx + 1) * 10}%`,
      count,
      fraction: count / frequencies.length,
    }))
  }, [frequencies])
  
  return (
    <div className="h-24">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={histogramData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <XAxis 
            dataKey="range" 
            tick={{ fill: '#8888a0', fontSize: 9 }}
            axisLine={{ stroke: '#2a2a3a' }}
            interval={0}
          />
          <YAxis hide />
          <Tooltip
            contentStyle={{
              backgroundColor: '#1a1a25',
              border: '1px solid #2a2a3a',
              borderRadius: '4px',
              fontSize: '11px',
            }}
            formatter={(v, name) => [v, 'Neurons']}
          />
          <Bar dataKey="count" radius={[2, 2, 0, 0]}>
            {histogramData.map((entry, idx) => (
              <Cell 
                key={idx} 
                fill={idx === 0 ? '#4a4a5a' : idx === 9 ? '#ef4444' : '#6366f1'} 
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
