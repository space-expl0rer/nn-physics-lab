/**
 * FileLoader - Landing screen for loading experiment files
 */

import React, { useCallback } from 'react'
import { useStore } from '../stores/useStore'
import { Upload, FileJson, Folder } from 'lucide-react'

export function FileLoader() {
  const { loadFromFile, loadExperiment } = useStore()
  
  const handleDrop = useCallback((e) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file && file.name.endsWith('.json')) {
      loadFromFile(file)
    }
  }, [loadFromFile])
  
  const handleDragOver = (e) => {
    e.preventDefault()
    e.currentTarget.classList.add('border-nn-accent')
  }
  
  const handleDragLeave = (e) => {
    e.currentTarget.classList.remove('border-nn-accent')
  }
  
  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) loadFromFile(file)
  }
  
  // Demo data (if available)
  const loadDemo = () => {
    loadExperiment('mnist_residual_mlp')
  }
  
  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="max-w-lg w-full">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-semibold mb-2">Welcome to NN Physics Lab</h2>
          <p className="text-nn-text-dim">
            Visualize neural network training dynamics. Load an experiment to begin.
          </p>
        </div>
        
        {/* Drag and drop zone */}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className="border-2 border-dashed border-nn-border rounded-xl p-12 text-center hover:border-nn-accent/50 transition-colors cursor-pointer"
        >
          <label className="cursor-pointer">
            <Upload className="w-12 h-12 text-nn-text-dim mx-auto mb-4" />
            <p className="text-lg mb-2">Drop experiment file here</p>
            <p className="text-nn-text-dim text-sm mb-4">or click to browse</p>
            <input
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="hidden"
            />
            <span className="inline-flex items-center gap-2 bg-nn-accent hover:bg-nn-accent/80 text-white px-4 py-2 rounded-lg">
              <FileJson className="w-4 h-4" />
              Select JSON File
            </span>
          </label>
        </div>
        
        {/* Quick actions */}
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            onClick={loadDemo}
            className="flex items-center gap-2 text-nn-text-dim hover:text-nn-text text-sm"
          >
            <Folder className="w-4 h-4" />
            Load demo experiment
          </button>
        </div>
        
        {/* Instructions */}
        <div className="mt-12 bg-nn-surface rounded-lg p-4 text-sm">
          <h3 className="font-medium mb-2">How to generate experiment data:</h3>
          <pre className="bg-nn-bg rounded p-3 overflow-x-auto font-mono text-xs text-nn-text-dim">
{`# In your project directory:
python examples/train_mnist.py

# This creates experiments/*.json`}
          </pre>
        </div>
      </div>
    </div>
  )
}
