/**
 * LossPanel - Display loss and accuracy curves over training
 */

import React, { useMemo } from 'react'
import { useStore } from '../../stores/useStore'
import { Panel, PanelPlaceholder } from '../PanelGrid'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'

export function LossPanel() {
  const { experiment, currentStep, panelSettings, updatePanelSetting } = useStore()
  const settings = panelSettings.loss
  
  const data = useMemo(() => {
    if (!experiment?.scalarSeries?.loss) return []
    
    const lossData = experiment.scalarSeries.loss
    const accData = experiment.scalarSeries.accuracy || []
    
    // Merge loss and accuracy data
    const merged = lossData.map(d => {
      const acc = accData.find(a => a.step === d.step)
      return {
        step: d.step,
        loss: settings.logScale ? Math.log10(Math.max(d.value, 1e-10)) : d.value,
        accuracy: acc?.value ?? null,
      }
    })
    
    return merged
  }, [experiment, settings.logScale])
  
  if (!data.length) {
    return (
      <Panel title="Loss & Accuracy">
        <PanelPlaceholder message="No loss data available" />
      </Panel>
    )
  }
  
  // Find current value
  const currentData = data.find(d => d.step === currentStep) || data[data.length - 1]
  
  return (
    <Panel 
      title="Loss & Accuracy"
      headerRight={
        <label className="flex items-center gap-1.5 text-xs text-nn-text-dim">
          <input
            type="checkbox"
            checked={settings.logScale}
            onChange={(e) => updatePanelSetting('loss', 'logScale', e.target.checked)}
            className="accent-nn-accent"
          />
          Log scale
        </label>
      }
    >
      {/* Current values */}
      <div className="flex gap-6 mb-4 text-sm">
        <div>
          <span className="text-nn-text-dim">Loss: </span>
          <span className="font-mono text-nn-error">
            {settings.logScale 
              ? Math.pow(10, currentData.loss).toExponential(3)
              : currentData.loss?.toFixed(4)}
          </span>
        </div>
        {currentData.accuracy !== null && (
          <div>
            <span className="text-nn-text-dim">Accuracy: </span>
            <span className="font-mono text-nn-success">
              {(currentData.accuracy * 100).toFixed(1)}%
            </span>
          </div>
        )}
      </div>
      
      {/* Chart */}
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
          <XAxis 
            dataKey="step" 
            tick={{ fill: '#8888a0', fontSize: 11 }}
            axisLine={{ stroke: '#2a2a3a' }}
            tickLine={{ stroke: '#2a2a3a' }}
          />
          <YAxis 
            yAxisId="loss"
            tick={{ fill: '#8888a0', fontSize: 11 }}
            axisLine={{ stroke: '#2a2a3a' }}
            tickLine={{ stroke: '#2a2a3a' }}
            width={50}
            tickFormatter={(v) => settings.logScale ? `1e${v.toFixed(0)}` : v.toFixed(2)}
          />
          <YAxis 
            yAxisId="acc"
            orientation="right"
            domain={[0, 1]}
            tick={{ fill: '#8888a0', fontSize: 11 }}
            axisLine={{ stroke: '#2a2a3a' }}
            tickLine={{ stroke: '#2a2a3a' }}
            width={40}
            tickFormatter={(v) => `${(v*100).toFixed(0)}%`}
          />
          <Tooltip 
            contentStyle={{ 
              backgroundColor: '#1a1a25', 
              border: '1px solid #2a2a3a',
              borderRadius: '4px',
              fontSize: '12px',
            }}
            labelStyle={{ color: '#8888a0' }}
            formatter={(value, name) => {
              if (name === 'loss') {
                return [settings.logScale ? Math.pow(10, value).toExponential(3) : value.toFixed(4), 'Loss']
              }
              return [(value * 100).toFixed(1) + '%', 'Accuracy']
            }}
          />
          <Line 
            yAxisId="loss"
            type="monotone" 
            dataKey="loss" 
            stroke="#ef4444" 
            dot={false}
            strokeWidth={1.5}
          />
          {data[0]?.accuracy !== null && (
            <Line 
              yAxisId="acc"
              type="monotone" 
              dataKey="accuracy" 
              stroke="#22c55e" 
              dot={false}
              strokeWidth={1.5}
            />
          )}
          <ReferenceLine 
            x={currentStep} 
            stroke="#6366f1" 
            strokeDasharray="3 3"
            yAxisId="loss"
          />
        </LineChart>
      </ResponsiveContainer>
    </Panel>
  )
}
