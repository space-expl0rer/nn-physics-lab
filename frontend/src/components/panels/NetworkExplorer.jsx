/**
 * NetworkExplorer - Interactive neural network architecture visualization
 * 
 * Features:
 * - Zoomable/pannable network graph
 * - Click layers to see weight matrices
 * - Hover to see values (weights, gradients, activations)
 * - Forward/backward pass animation
 * - Config display (optimizer, lr, weight decay)
 */

import React, { useState, useCallback, useMemo, useEffect } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  Handle,
  Position,
  MarkerType,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useStore } from '../../stores/useStore'
import clsx from 'clsx'

// ============================================================================
// Custom Node Components
// ============================================================================

// Input layer node
function InputNode({ data, selected }) {
  return (
<<<<<<< HEAD
    <div className={clsx(
      'px-4 py-3 rounded-lg border-2 bg-nn-surface-2 min-w-[120px] text-center transition-all',
      selected ? 'border-nn-accent shadow-lg shadow-nn-accent/20' : 'border-nn-border'
    )}>
      <div className="text-xs text-nn-text-dim mb-1">Input</div>
      <div className="text-lg font-mono text-nn-text">{data.shape}</div>
      <Handle type="source" position={Position.Right} className="!bg-nn-accent !w-3 !h-3" />
    </div>
  )
}

// Hidden/Linear layer node
function LayerNode({ data, selected }) {
  const hasGradient = data.gradientNorm !== undefined
  const gradientColor = hasGradient 
    ? data.gradientNorm > 1 ? 'text-nn-warning' 
    : data.gradientNorm < 0.01 ? 'text-nn-error' 
    : 'text-nn-success'
    : 'text-nn-text-dim'

  return (
    <div className={clsx(
      'px-4 py-3 rounded-lg border-2 bg-nn-surface-2 min-w-[140px] transition-all cursor-pointer',
      selected ? 'border-nn-accent shadow-lg shadow-nn-accent/20' : 'border-nn-border',
      'hover:border-nn-accent/50'
    )}>
      <Handle type="target" position={Position.Left} className="!bg-nn-accent !w-3 !h-3" />
      
      <div className="text-xs text-nn-text-dim mb-1">{data.type || 'Linear'}</div>
      <div className="text-sm font-mono text-nn-text mb-2">{data.name}</div>
      
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="text-nn-text-dim">In:</span>
          <span className="ml-1 text-nn-text">{data.inFeatures}</span>
        </div>
        <div>
          <span className="text-nn-text-dim">Out:</span>
          <span className="ml-1 text-nn-text">{data.outFeatures}</span>
        </div>
      </div>
      
      {data.weightNorm !== undefined && (
        <div className="mt-2 pt-2 border-t border-nn-border grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="text-nn-text-dim">W:</span>
            <span className="ml-1 text-nn-text">{data.weightNorm.toFixed(3)}</span>
          </div>
          <div>
            <span className="text-nn-text-dim">∇:</span>
            <span className={clsx('ml-1', gradientColor)}>
              {hasGradient ? data.gradientNorm.toFixed(4) : '—'}
            </span>
          </div>
        </div>
      )}
      
      <Handle type="source" position={Position.Right} className="!bg-nn-accent !w-3 !h-3" />
    </div>
  )
}

// Activation function node
function ActivationNode({ data, selected }) {
  return (
    <div className={clsx(
      'px-3 py-2 rounded-full border-2 bg-nn-surface-2 min-w-[80px] text-center transition-all',
      selected ? 'border-nn-accent-2 shadow-lg shadow-nn-accent-2/20' : 'border-nn-border'
    )}>
      <Handle type="target" position={Position.Left} className="!bg-nn-accent-2 !w-2 !h-2" />
      <div className="text-sm font-mono text-nn-accent-2">{data.name}</div>
      <Handle type="source" position={Position.Right} className="!bg-nn-accent-2 !w-2 !h-2" />
    </div>
  )
}

// Residual block node (expandable)
function BlockNode({ data, selected }) {
  return (
    <div className={clsx(
      'px-4 py-3 rounded-xl border-2 border-dashed bg-nn-surface min-w-[160px] transition-all cursor-pointer',
      selected ? 'border-nn-accent shadow-lg shadow-nn-accent/20' : 'border-nn-border',
      'hover:border-nn-accent/50'
    )}>
      <Handle type="target" position={Position.Left} className="!bg-nn-accent !w-3 !h-3" />
      
      <div className="text-xs text-nn-accent mb-1">Residual Block</div>
      <div className="text-sm font-mono text-nn-text mb-2">{data.name}</div>
      
      <div className="text-xs text-nn-text-dim">
        {data.layers?.length || 0} layers • {data.params?.toLocaleString() || '?'} params
      </div>
      
      {data.expanded && (
        <div className="mt-2 pt-2 border-t border-nn-border text-xs text-nn-text-dim">
          Click to expand
        </div>
      )}
      
      <Handle type="source" position={Position.Right} className="!bg-nn-accent !w-3 !h-3" />
    </div>
  )
}

// Output layer node
function OutputNode({ data, selected }) {
  return (
    <div className={clsx(
      'px-4 py-3 rounded-lg border-2 bg-nn-surface-2 min-w-[120px] text-center transition-all',
      selected ? 'border-nn-success shadow-lg shadow-nn-success/20' : 'border-nn-border'
    )}>
      <Handle type="target" position={Position.Left} className="!bg-nn-success !w-3 !h-3" />
      <div className="text-xs text-nn-text-dim mb-1">Output</div>
      <div className="text-lg font-mono text-nn-text">{data.shape}</div>
      {data.activation && (
        <div className="text-xs text-nn-accent-2 mt-1">{data.activation}</div>
      )}
    </div>
  )
}

const nodeTypes = {
  input: InputNode,
  layer: LayerNode,
  activation: ActivationNode,
  block: BlockNode,
  output: OutputNode,
}

// ============================================================================
// Weight Matrix Heatmap (shown when layer is selected)
// ============================================================================

function WeightHeatmap({ weights, gradients, shape, name }) {
  const [rows, cols] = shape || [0, 0]
  const maxDisplay = 32 // Max dimensions to display
  
  const displayRows = Math.min(rows, maxDisplay)
  const displayCols = Math.min(cols, maxDisplay)
  
  // Normalize weights for color mapping
  const normalize = (arr) => {
    if (!arr || arr.length === 0) return []
    const flat = arr.flat()
    const min = Math.min(...flat)
    const max = Math.max(...flat)
    const range = max - min || 1
    return arr.map(row => 
      row.map(v => (v - min) / range)
    )
  }
  
  const normalizedWeights = useMemo(() => {
    if (!weights) return null
    // Take subset if too large
    const subset = weights.slice(0, displayRows).map(row => row.slice(0, displayCols))
    return normalize(subset)
  }, [weights, displayRows, displayCols])
  
  if (!normalizedWeights) {
    return (
      <div className="text-nn-text-dim text-sm">
        No weight data available for this layer
      </div>
    )
  }
  
  const cellSize = Math.max(4, Math.min(12, 300 / Math.max(displayRows, displayCols)))
  
  return (
    <div>
      <div className="text-sm text-nn-text mb-2">
        {name} — Shape: [{rows}, {cols}]
        {(rows > maxDisplay || cols > maxDisplay) && (
          <span className="text-nn-text-dim ml-2">(showing {displayRows}×{displayCols})</span>
        )}
      </div>
      
      <div 
        className="inline-grid gap-px bg-nn-border rounded overflow-hidden"
        style={{
          gridTemplateColumns: `repeat(${displayCols}, ${cellSize}px)`,
        }}
      >
        {normalizedWeights.map((row, i) =>
          row.map((val, j) => (
            <div
              key={`${i}-${j}`}
              className="transition-colors"
              style={{
                width: cellSize,
                height: cellSize,
                backgroundColor: val > 0.5 
                  ? `rgba(99, 102, 241, ${val})` // Blue for positive
                  : `rgba(239, 68, 68, ${1 - val})`, // Red for negative
              }}
              title={`[${i},${j}]: ${weights[i]?.[j]?.toFixed(4) || '?'}`}
            />
          ))
        )}
      </div>
      
      <div className="flex gap-4 mt-2 text-xs text-nn-text-dim">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-red-500 rounded" />
          <span>Negative</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-nn-accent rounded" />
          <span>Positive</span>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// Config Panel
// ============================================================================

function ConfigPanel({ config }) {
  if (!config) return null
  
  return (
    <div className="absolute top-4 right-4 bg-nn-surface-2 border border-nn-border rounded-lg p-3 text-sm max-w-[200px]">
      <div className="text-nn-text-dim text-xs mb-2">Training Config</div>
      
      <div className="space-y-1">
        {config.optimizer && (
          <div className="flex justify-between">
            <span className="text-nn-text-dim">Optimizer:</span>
            <span className="text-nn-text font-mono">{config.optimizer}</span>
          </div>
        )}
        {config.learning_rate !== undefined && (
          <div className="flex justify-between">
            <span className="text-nn-text-dim">LR:</span>
            <span className="text-nn-text font-mono">{config.learning_rate}</span>
          </div>
        )}
        {config.weight_decay !== undefined && (
          <div className="flex justify-between">
            <span className="text-nn-text-dim">Weight Decay:</span>
            <span className="text-nn-text font-mono">{config.weight_decay}</span>
          </div>
        )}
        {config.batch_size !== undefined && (
          <div className="flex justify-between">
            <span className="text-nn-text-dim">Batch:</span>
            <span className="text-nn-text font-mono">{config.batch_size}</span>
          </div>
        )}
        {config.total_params !== undefined && (
          <div className="flex justify-between">
            <span className="text-nn-text-dim">Params:</span>
            <span className="text-nn-text font-mono">{config.total_params.toLocaleString()}</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// Main Component
// ============================================================================

export default function NetworkExplorer() {
  const { experiment, currentStep, getCurrentStepData } = useStore()
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [selectedNode, setSelectedNode] = useState(null)
  const [viewMode, setViewMode] = useState('network') // network, layer, neuron
  
  const stepData = getCurrentStepData()
  
  // Build network graph from experiment architecture
  useEffect(() => {
    if (!experiment?.architecture) {
      // Fallback: infer from weight data
      buildGraphFromWeights()
      return
    }
    buildGraphFromArchitecture(experiment.architecture)
  }, [experiment])
  
  // Update node data with current step values
  useEffect(() => {
    if (!stepData?.weights?.layers && !stepData?.gradients?.layers) return
    
    setNodes(nodes => nodes.map(node => {
      if (node.type !== 'layer') return node
      
      const weightData = stepData.weights?.layers?.[node.data.paramName]
      const gradData = stepData.gradients?.layers?.[node.data.paramName]
      
      return {
        ...node,
        data: {
          ...node.data,
          weightNorm: weightData?.norm,
          gradientNorm: gradData?.norm,
        }
      }
    }))
  }, [stepData])
  
  // Build graph from architecture metadata
  const buildGraphFromArchitecture = useCallback((arch) => {
    const newNodes = []
    const newEdges = []
    let x = 0
    const xSpacing = 200
    const yCenter = 200
    
    // Input node
    newNodes.push({
      id: 'input',
      type: 'input',
      position: { x, y: yCenter },
      data: { shape: arch.input_shape || '?' }
    })
    x += xSpacing
    
    // Layers
    arch.layers?.forEach((layer, i) => {
      const nodeId = `layer-${i}`
      
      if (layer.type === 'block') {
        newNodes.push({
          id: nodeId,
          type: 'block',
          position: { x, y: yCenter },
          data: {
            name: layer.name,
            layers: layer.sublayers,
            params: layer.params,
          }
        })
      } else {
        newNodes.push({
          id: nodeId,
          type: 'layer',
          position: { x, y: yCenter },
          data: {
            name: layer.name,
            type: layer.type,
            inFeatures: layer.in_features,
            outFeatures: layer.out_features,
            paramName: layer.param_name,
          }
        })
      }
      
      // Edge from previous
      const prevId = i === 0 ? 'input' : `layer-${i - 1}`
      newEdges.push({
        id: `e-${prevId}-${nodeId}`,
        source: prevId,
        target: nodeId,
        animated: true,
        style: { stroke: '#6366f1' },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
      })
      
      x += xSpacing
    })
    
    // Output node
    newNodes.push({
      id: 'output',
      type: 'output',
      position: { x, y: yCenter },
      data: { 
        shape: arch.output_shape || '?',
        activation: arch.output_activation,
      }
    })
    
    const lastLayerId = arch.layers?.length > 0 ? `layer-${arch.layers.length - 1}` : 'input'
    newEdges.push({
      id: `e-${lastLayerId}-output`,
      source: lastLayerId,
      target: 'output',
      animated: true,
      style: { stroke: '#22c55e' },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#22c55e' },
    })
    
    setNodes(newNodes)
    setEdges(newEdges)
  }, [])
  
  // Fallback: build graph from weight layer names
  const buildGraphFromWeights = useCallback(() => {
    if (!experiment?.history?.[0]?.weights?.layers) return
    
    const layers = Object.keys(experiment.history[0].weights.layers)
    const newNodes = []
    const newEdges = []
    let x = 0
    const xSpacing = 180
    const yCenter = 200
    
    // Input
    newNodes.push({
      id: 'input',
      type: 'input',
      position: { x, y: yCenter },
      data: { shape: '?' }
    })
    x += xSpacing
    
    // Group by layer type
    const weightLayers = layers.filter(l => l.includes('weight'))
    
    weightLayers.forEach((layerName, i) => {
      const nodeId = `layer-${i}`
      const shape = experiment.history[0].weights.layers[layerName]?.shape || []
      
      newNodes.push({
        id: nodeId,
        type: 'layer',
        position: { x, y: yCenter },
        data: {
          name: layerName.replace('.weight', ''),
          type: 'Linear',
          inFeatures: shape[1] || '?',
          outFeatures: shape[0] || '?',
          paramName: layerName,
        }
      })
      
      const prevId = i === 0 ? 'input' : `layer-${i - 1}`
      newEdges.push({
        id: `e-${prevId}-${nodeId}`,
        source: prevId,
        target: nodeId,
        animated: true,
        style: { stroke: '#6366f1' },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
      })
      
      x += xSpacing
    })
    
    // Output
    newNodes.push({
      id: 'output',
      type: 'output',
      position: { x, y: yCenter },
      data: { shape: '10' }
    })
    
    if (weightLayers.length > 0) {
      newEdges.push({
        id: `e-layer-${weightLayers.length - 1}-output`,
        source: `layer-${weightLayers.length - 1}`,
        target: 'output',
        animated: true,
        style: { stroke: '#22c55e' },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#22c55e' },
      })
    }
    
    setNodes(newNodes)
    setEdges(newEdges)
  }, [experiment])
  
  const onNodeClick = useCallback((event, node) => {
    setSelectedNode(node)
  }, [])
  
  const onPaneClick = useCallback(() => {
    setSelectedNode(null)
  }, [])
  
  // Get weight matrix for selected layer
  const selectedLayerWeights = useMemo(() => {
    if (!selectedNode || selectedNode.type !== 'layer') return null
    if (!stepData?.weights?.layers) return null
    
    const paramName = selectedNode.data.paramName
    const layerData = stepData.weights.layers[paramName]
    
    return {
      shape: layerData?.shape,
      histogram: layerData?.histogram,
    }
  }, [selectedNode, stepData])
  
  if (!experiment) {
    return (
      <div className="h-full flex items-center justify-center text-nn-text-dim">
        Load an experiment to explore network architecture
      </div>
    )
  }
  
  return (
    <div className="h-full flex">
      {/* Graph View */}
      <div className="flex-1 relative">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          nodeTypes={nodeTypes}
          fitView
          minZoom={0.1}
          maxZoom={4}
          defaultEdgeOptions={{
            type: 'smoothstep',
          }}
        >
          <Background color="#2a2a3a" gap={20} />
          <Controls className="!bg-nn-surface-2 !border-nn-border !rounded-lg" />
          <MiniMap 
            className="!bg-nn-surface-2 !border-nn-border !rounded-lg"
            nodeColor={(node) => {
              if (node.type === 'input') return '#6366f1'
              if (node.type === 'output') return '#22c55e'
              if (node.type === 'block') return '#8b5cf6'
              return '#4a4a5a'
            }}
          />
        </ReactFlow>
        
        <ConfigPanel config={experiment.config} />
        
        {/* View mode toggle */}
        <div className="absolute bottom-4 left-4 flex gap-2">
          {['network', 'layer', 'neuron'].map(mode => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={clsx(
                'px-3 py-1 rounded text-sm capitalize transition-colors',
                viewMode === mode
                  ? 'bg-nn-accent text-white'
                  : 'bg-nn-surface-2 text-nn-text-dim hover:text-nn-text'
              )}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>
      
      {/* Detail Panel (shown when layer selected) */}
      {selectedNode && selectedNode.type === 'layer' && (
        <div className="w-80 bg-nn-surface border-l border-nn-border p-4 overflow-auto">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-mono text-nn-text">
              {selectedNode.data.name}
            </h3>
            <button
              onClick={() => setSelectedNode(null)}
              className="text-nn-text-dim hover:text-nn-text"
            >
              ✕
            </button>
          </div>
          
          <div className="space-y-4">
            {/* Layer info */}
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-nn-text-dim">Type:</div>
              <div className="text-nn-text">{selectedNode.data.type}</div>
              
              <div className="text-nn-text-dim">Input:</div>
              <div className="text-nn-text font-mono">{selectedNode.data.inFeatures}</div>
              
              <div className="text-nn-text-dim">Output:</div>
              <div className="text-nn-text font-mono">{selectedNode.data.outFeatures}</div>
              
              {selectedNode.data.weightNorm && (
                <>
                  <div className="text-nn-text-dim">Weight Norm:</div>
                  <div className="text-nn-text font-mono">
                    {selectedNode.data.weightNorm.toFixed(4)}
                  </div>
                </>
              )}
              
              {selectedNode.data.gradientNorm && (
                <>
                  <div className="text-nn-text-dim">Gradient Norm:</div>
                  <div className="text-nn-text font-mono">
                    {selectedNode.data.gradientNorm.toFixed(6)}
                  </div>
                </>
              )}
            </div>
            
            {/* Weight histogram */}
            {selectedLayerWeights?.histogram && (
              <div>
                <div className="text-sm text-nn-text-dim mb-2">Weight Distribution</div>
                <div className="h-24 flex items-end gap-px">
                  {selectedLayerWeights.histogram.counts.map((count, i) => {
                    const maxCount = Math.max(...selectedLayerWeights.histogram.counts)
                    const height = (count / maxCount) * 100
                    return (
                      <div
                        key={i}
                        className="flex-1 bg-nn-accent rounded-t transition-all hover:bg-nn-accent-2"
                        style={{ height: `${height}%` }}
                        title={`${count} weights`}
                      />
                    )
                  })}
                </div>
                <div className="flex justify-between text-xs text-nn-text-dim mt-1">
                  <span>{selectedLayerWeights.histogram.bin_edges[0]?.toFixed(2)}</span>
                  <span>{selectedLayerWeights.histogram.bin_edges.slice(-1)[0]?.toFixed(2)}</span>
                </div>
              </div>
            )}
            
            {/* Activation stats if available */}
            {stepData?.activations?.layers?.[selectedNode.data.name.replace('.weight', '')] && (
              <div>
                <div className="text-sm text-nn-text-dim mb-2">Activation Stats</div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="text-nn-text-dim">Mean:</div>
                  <div className="text-nn-text font-mono">
                    {stepData.activations.layers[selectedNode.data.name.replace('.weight', '')].mean?.toFixed(4)}
                  </div>
                  <div className="text-nn-text-dim">Std:</div>
                  <div className="text-nn-text font-mono">
                    {stepData.activations.layers[selectedNode.data.name.replace('.weight', '')].std?.toFixed(4)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
=======
    &lt;div className={clsx(
      'px-4 py-3 rounded-lg border-2 bg-nn-surface-2 min-w-[120px] text-center transition-all',
      selected ? 'border-nn-accent shadow-lg shadow-nn-accent/20' : 'border-nn-border'
    )}&gt;
      &lt;div className="text-xs text-nn-text-dim mb-1"&gt;Input&lt;/div&gt;
      &lt;div className="text-lg font-mono text-nn-text"&gt;{data.shape}&lt;/div&gt;
      &lt;Handle type="source" position={Position.Right} className="!bg-nn-accent !w-3 !h-3" /&gt;
    &lt;/div&gt;
  )
}

// ... rest of file
>>>>>>> f71d189835e7fe9033c6488f42dd0960d31a1ccc
