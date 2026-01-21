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
