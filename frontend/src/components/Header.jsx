/**
 * Header - Top navigation bar with experiment info
 */

import React from 'react'
import { useStore } from '../stores/useStore'
import { Activity, Upload, Settings } from 'lucide-react'

export function Header() {
  const { experiment, loadFromFile } = useStore()
  
  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) loadFromFile(file)
  }
  
  return (
    <header className="h-14 bg-nn-surface border-b border-nn-border flex items-center px-4 justify-between">
      <div className="flex items-center gap-3">
        <Activity className="w-6 h-6 text-nn-accent" />
        <h1 className="font-semibold text-lg">NN Physics Lab</h1>
        
        {experiment?.metadata && (
          <span className="text-nn-text-dim text-sm ml-4">
            {experiment.metadata.name}
          </span>
        )}
      </div>
      
      <div className="flex items-center gap-2">
        <label className="cursor-pointer hover:bg-nn-surface-2 px-3 py-1.5 rounded flex items-center gap-2 text-sm">
          <Upload className="w-4 h-4" />
          Load Experiment
          <input
            type="file"
            accept=".json"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      </div>
    </header>
  )
}
