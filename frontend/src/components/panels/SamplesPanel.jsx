/**
 * SamplesPanel - Display per-sample loss trajectories
 * 
 * Shows:
 * - Loss over time for individual tracked samples
 * - Sample correctness over time
 * - Which samples are learned first/last
 */

import React, { useMemo, useState } from 'react'
import { useStore } from '../../stores/useStore'
import { Panel, PanelPlaceholder } from '../PanelGrid'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'
import { Check, X } from 'lucide-react'

export function SamplesPanel() {
  const { experiment, currentStep } = useStore()
  const getCurrentSamples = useStore(state => state.getCurrentSamples)
  
  const [selectedSamples, setSelectedSamples] = useState(null) // null = all
  
  const samples = getCurrentSamples()
  
  // Per-sample loss trajectories
  const sampleSeries = useMemo(() => {
    if (!experiment?.history) return []
    
    const series = []
    const sampleSteps = experiment.history.filter(h => h.samples?.sample_losses?.length > 0)
    
    if (sampleSteps.length === 0) return []
    
    const numSamples = sampleSteps[0].samples.sample_losses.length
    const sampleIndices = sampleSteps[0].samples.sample_indices || 
      Array.from({ length: numSamples }, (_, i) => i)
    
    for (let i = 0; i < numSamples; i++) {
      series.push({
        index: sampleIndices[i],
        data: sampleSteps.map(h => ({
          step: h.step,
          loss: h.samples.sample_losses[i],
          correct: h.samples.sample_correct?.[i],
        }))
      })
    }
    
    return series
  }, [experiment])
  
  // Current sample states
  const currentSampleStates = useMemo(() => {
    if (!samples?.sample_losses) return []
    return samples.sample_losses.map((loss, idx) => ({
      index: samples.sample_indices?.[idx] ?? idx,
      loss,
      correct: samples.sample_correct?.[idx],
    }))
  }, [samples])
  
  // Toggle sample selection
  const toggleSample = (idx) => {
    if (selectedSamples === null) {
      setSelectedSamples([idx])
    } else if (selectedSamples.includes(idx)) {
      const next = selectedSamples.filter(i => i !== idx)
      setSelectedSamples(next.length ? next : null)
    } else {
      setSelectedSamples([...selectedSamples, idx])
    }
  }
  
  if (!sampleSeries.length) {
    return (
      <Panel title="Sample Trajectories">
        <PanelPlaceholder message="No sample tracking data available" />
      </Panel>
    )
  }
  
  const visibleSamples = selectedSamples === null 
    ? sampleSeries 
    : sampleSeries.filter(s => selectedSamples.includes(s.index))
  
  return (
    <Panel 
      title="Sample Trajectories"
      minHeight="400px"
      headerRight={
        <button
          onClick={() => setSelectedSamples(null)}
          className="text-xs text-nn-text-dim hover:text-nn-text"
        >
          Show all
        </button>
      }
    >
      {/* Sample selector */}
      <div className="flex flex-wrap gap-1 mb-3">
        {currentSampleStates.map((sample, idx) => (
          <button
            key={idx}
            onClick={() => toggleSample(sample.index)}
            className={`
              px-2 py-1 text-xs rounded border
              ${(selectedSamples === null || selectedSamples.includes(sample.index))
                ? 'bg-nn-accent/20 border-nn-accent text-nn-accent'
                : 'bg-nn-surface-2 border-nn-border text-nn-text-dim'
              }
            `}
          >
            <span className="font-mono">#{sample.index}</span>
            {sample.correct !== null && sample.correct !== undefined && (
              sample.correct 
                ? <Check className="w-3 h-3 inline ml-1 text-nn-success" />
                : <X className="w-3 h-3 inline ml-1 text-nn-error" />
            )}
          </button>
        ))}
      </div>
      
      {/* Current loss values */}
      <div className="mb-3 text-xs">
        <div className="text-nn-text-dim mb-1">Current losses:</div>
        <div className="flex flex-wrap gap-2">
          {currentSampleStates.map((sample, idx) => (
            <span 
              key={idx}
              className="font-mono"
              style={{ 
                color: `hsl(${(idx * 37) % 360}, 70%, 60%)`,
                opacity: (selectedSamples === null || selectedSamples.includes(sample.index)) ? 1 : 0.3
              }}
            >
              #{sample.index}: {sample.loss?.toFixed(3)}
            </span>
          ))}
        </div>
      </div>
      
      {/* Loss trajectories chart */}
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
            <XAxis 
              dataKey="step"
              type="number"
              domain={['auto', 'auto']}
              tick={{ fill: '#8888a0', fontSize: 11 }}
              axisLine={{ stroke: '#2a2a3a' }}
            />
            <YAxis 
              tick={{ fill: '#8888a0', fontSize: 11 }}
              axisLine={{ stroke: '#2a2a3a' }}
              tickFormatter={(v) => v.toFixed(2)}
              width={40}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: '#1a1a25', 
                border: '1px solid #2a2a3a',
                borderRadius: '4px',
                fontSize: '11px',
              }}
            />
            {visibleSamples.map((sample, idx) => (
              <Line 
                key={sample.index}
                data={sample.data}
                type="monotone" 
                dataKey="loss" 
                stroke={`hsl(${(sampleSeries.indexOf(sample) * 37) % 360}, 70%, 60%)`}
                dot={false}
                strokeWidth={1.5}
                name={`Sample #${sample.index}`}
              />
            ))}
            <ReferenceLine x={currentStep} stroke="#6366f1" strokeDasharray="3 3" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      
      {/* Learning order analysis */}
      <div className="mt-4 text-xs">
        <div className="text-nn-text-dim mb-1">Learning order (by final loss):</div>
        <div className="flex flex-wrap gap-1">
          {[...sampleSeries]
            .sort((a, b) => {
              const lastA = a.data[a.data.length - 1]?.loss ?? Infinity
              const lastB = b.data[b.data.length - 1]?.loss ?? Infinity
              return lastA - lastB
            })
            .map((sample, rank) => (
              <span 
                key={sample.index}
                className="font-mono px-1.5 py-0.5 rounded bg-nn-surface-2"
                style={{ color: `hsl(${(sampleSeries.indexOf(sample) * 37) % 360}, 70%, 60%)` }}
              >
                {rank + 1}. #{sample.index}
              </span>
            ))
          }
        </div>
      </div>
    </Panel>
  )
}
