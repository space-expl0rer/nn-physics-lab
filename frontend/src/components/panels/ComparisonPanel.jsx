/**
 * ComparisonPanel - Compare multiple experiments side by side
 * 
 * For comparing:
 * - Different optimizers (SGD vs Adam vs AdamW)
 * - Different regularization (weight decay, dropout)
 * - Different architectures
 * - Different learning rates
 */

import React, { useMemo, useState } from 'react'
import { useStore, useExperimentComparison } from '../../stores/useStore'
import { Panel, PanelPlaceholder } from '../PanelGrid'
import { 
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  Legend, ReferenceLine
} from 'recharts'
import { Plus, X, Upload, BarChart3 } from 'lucide-react'

// Colors for different experiments
const EXPERIMENT_COLORS = [
  '#6366f1', '#22c55e', '#f97316', '#ec4899', '#06b6d4',
  '#eab308', '#8b5cf6', '#ef4444', '#14b8a6', '#f43f5e',
]

export function ComparisonPanel() {
  const { experiment, currentStep } = useStore()
  const { experiments, active, toggle, remove, add } = useExperimentComparison()
  
  const [metric, setMetric] = useState('loss')
  const [isDragging, setIsDragging] = useState(false)
  
  const experimentNames = Object.keys(experiments)
  
  // Build comparison data
  const comparisonData = useMemo(() => {
    if (active.length === 0) return []
    
    // Find all unique steps across all experiments
    const allSteps = new Set()
    active.forEach(name => {
      const exp = experiments[name]
      if (exp?.scalarSeries?.[metric]) {
        exp.scalarSeries[metric].forEach(d => allSteps.add(d.step))
      }
    })
    
    const sortedSteps = Array.from(allSteps).sort((a, b) => a - b)
    
    // Build merged data
    return sortedSteps.map(step => {
      const point = { step }
      active.forEach(name => {
        const exp = experiments[name]
        const dataPoint = exp?.scalarSeries?.[metric]?.find(d => d.step === step)
        point[name] = dataPoint?.value
      })
      return point
    })
  }, [experiments, active, metric])
  
  // Extract experiment configs for comparison table
  const configComparison = useMemo(() => {
    const configs = {}
    active.forEach(name => {
      const exp = experiments[name]
      if (exp?.config) {
        configs[name] = exp.config
      }
    })
    return configs
  }, [experiments, active])
  
  // Handle file drop for adding experiments
  const handleDrop = async (e) => {
    e.preventDefault()
    setIsDragging(false)
    
    const files = Array.from(e.dataTransfer.files).filter(f => f.name.endsWith('.json'))
    for (const file of files) {
      await add(file)
    }
  }
  
  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files).filter(f => f.name.endsWith('.json'))
    for (const file of files) {
      await add(file)
    }
    e.target.value = ''  // Reset input
  }
  
  // Available metrics
  const availableMetrics = useMemo(() => {
    const metrics = new Set(['loss', 'accuracy'])
    active.forEach(name => {
      const exp = experiments[name]
      if (exp?.scalarSeries) {
        Object.keys(exp.scalarSeries).forEach(k => metrics.add(k))
      }
    })
    return Array.from(metrics)
  }, [experiments, active])
  
  if (experimentNames.length === 0) {
    return (
      <Panel title="Compare Experiments">
        <div 
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          className={`h-full flex items-center justify-center border-2 border-dashed rounded-lg transition-colors ${
            isDragging ? 'border-nn-accent bg-nn-accent/5' : 'border-nn-border'
          }`}
        >
          <label className="cursor-pointer text-center">
            <Plus className="w-8 h-8 mx-auto mb-2 text-nn-text-dim" />
            <p className="text-sm text-nn-text-dim mb-2">Drop experiment files here</p>
            <p className="text-xs text-nn-text-dim">or click to browse</p>
            <input
              type="file"
              accept=".json"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>
      </Panel>
    )
  }
  
  return (
    <Panel 
      title="Compare Experiments"
      minHeight="450px"
      headerRight={
        <div className="flex items-center gap-2">
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="bg-nn-surface-2 border border-nn-border rounded px-2 py-0.5 text-xs"
          >
            {availableMetrics.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <label className="cursor-pointer p-1 hover:bg-nn-surface-2 rounded">
            <Plus className="w-4 h-4 text-nn-text-dim" />
            <input
              type="file"
              accept=".json"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>
      }
    >
      {/* Experiment toggles */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        {experimentNames.map((name, idx) => {
          const isActive = active.includes(name)
          const color = EXPERIMENT_COLORS[idx % EXPERIMENT_COLORS.length]
          
          return (
            <div 
              key={name}
              className={`
                flex items-center gap-1.5 px-2 py-1 rounded text-xs
                ${isActive ? 'bg-nn-surface-2' : 'bg-nn-bg opacity-50'}
              `}
            >
              <button
                onClick={() => toggle(name)}
                className="flex items-center gap-1.5"
              >
                <div 
                  className="w-3 h-3 rounded-sm"
                  style={{ backgroundColor: isActive ? color : '#4a4a5a' }}
                />
                <span className={isActive ? 'text-nn-text' : 'text-nn-text-dim'}>
                  {name}
                </span>
              </button>
              <button
                onClick={() => remove(name)}
                className="text-nn-text-dim hover:text-nn-error ml-1"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )
        })}
      </div>
      
      {/* Comparison chart */}
      {active.length > 0 && comparisonData.length > 0 ? (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={comparisonData} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
              <XAxis 
                dataKey="step" 
                tick={{ fill: '#8888a0', fontSize: 11 }}
                axisLine={{ stroke: '#2a2a3a' }}
              />
              <YAxis 
                tick={{ fill: '#8888a0', fontSize: 11 }}
                axisLine={{ stroke: '#2a2a3a' }}
                tickFormatter={(v) => {
                  if (metric === 'accuracy') return `${(v * 100).toFixed(0)}%`
                  if (v < 0.01 || v >= 1000) return v.toExponential(1)
                  return v.toFixed(2)
                }}
                width={50}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#1a1a25', 
                  border: '1px solid #2a2a3a',
                  borderRadius: '4px',
                  fontSize: '11px',
                }}
                formatter={(v, name) => [
                  metric === 'accuracy' ? `${(v * 100).toFixed(2)}%` : v?.toFixed(4),
                  name
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {active.map((name, idx) => (
                <Line 
                  key={name}
                  type="monotone" 
                  dataKey={name} 
                  stroke={EXPERIMENT_COLORS[experimentNames.indexOf(name) % EXPERIMENT_COLORS.length]}
                  dot={false}
                  strokeWidth={2}
                  connectNulls
                />
              ))}
              <ReferenceLine x={currentStep} stroke="#ffffff30" strokeDasharray="3 3" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-48 flex items-center justify-center text-nn-text-dim text-sm">
          Select experiments to compare
        </div>
      )}
      
      {/* Config comparison table */}
      {active.length > 0 && Object.keys(configComparison).length > 0 && (
        <div className="mt-4">
          <div className="flex items-center gap-2 mb-2">
            <BarChart3 className="w-4 h-4 text-nn-text-dim" />
            <span className="text-sm font-medium">Configuration Comparison</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-nn-border">
                  <th className="text-left py-1 px-2 text-nn-text-dim">Setting</th>
                  {active.map((name, idx) => (
                    <th 
                      key={name} 
                      className="text-left py-1 px-2"
                      style={{ color: EXPERIMENT_COLORS[experimentNames.indexOf(name) % EXPERIMENT_COLORS.length] }}
                    >
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* Optimizer */}
                <ConfigRow 
                  label="Optimizer" 
                  values={active.map(name => configComparison[name]?.optimizer || '-')} 
                />
                {/* Learning Rate */}
                <ConfigRow 
                  label="Learning Rate" 
                  values={active.map(name => {
                    const lr = configComparison[name]?.optimizer_config?.lr
                    return lr ? lr.toExponential(1) : '-'
                  })} 
                />
                {/* Weight Decay */}
                <ConfigRow 
                  label="Weight Decay" 
                  values={active.map(name => {
                    const wd = configComparison[name]?.optimizer_config?.weight_decay
                    return wd !== undefined ? wd.toString() : '-'
                  })} 
                />
                {/* Architecture */}
                <ConfigRow 
                  label="d_model" 
                  values={active.map(name => configComparison[name]?.model_config?.d_model || '-')} 
                />
                <ConfigRow 
                  label="n_blocks" 
                  values={active.map(name => configComparison[name]?.model_config?.n_blocks || '-')} 
                />
                {/* Batch Size */}
                <ConfigRow 
                  label="Batch Size" 
                  values={active.map(name => configComparison[name]?.batch_size || '-')} 
                />
              </tbody>
            </table>
          </div>
        </div>
      )}
      
      {/* Drop zone for adding more */}
      <div 
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
        onDragLeave={() => setIsDragging(false)}
        className={`
          mt-4 py-2 border border-dashed rounded text-center text-xs
          ${isDragging ? 'border-nn-accent bg-nn-accent/5' : 'border-nn-border text-nn-text-dim'}
        `}
      >
        Drop more experiments to compare
      </div>
    </Panel>
  )
}

// Helper component for config table rows
function ConfigRow({ label, values }) {
  // Highlight differences
  const allSame = values.every(v => v === values[0])
  
  return (
    <tr className="border-b border-nn-border/50">
      <td className="py-1 px-2 text-nn-text-dim">{label}</td>
      {values.map((value, idx) => (
        <td 
          key={idx} 
          className={`py-1 px-2 font-mono ${!allSame ? 'text-nn-warning' : ''}`}
        >
          {value}
        </td>
      ))}
    </tr>
  )
}

export default ComparisonPanel
