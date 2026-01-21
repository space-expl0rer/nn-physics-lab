/**
 * Main application state store using Zustand.
 * 
 * Manages:
 * - Experiment data (loaded from JSON) - supports multiple experiments for comparison
 * - Timeline state (current step, playback)
 * - Panel visibility and settings
 * - User selections (layers, neurons, samples, weights to focus on)
 */

import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'

// Helper to get data at a specific step
const getStepData = (history, step) => {
  if (!history || history.length === 0) return null
  const exactMatch = history.find(h => h.step === step)
  if (exactMatch) return exactMatch
  const candidates = history.filter(h => h.step <= step)
  if (candidates.length === 0) return history[0]
  return candidates[candidates.length - 1]
}

export const useStore = create(
  subscribeWithSelector((set, get) => ({
    // ==================== EXPERIMENT DATA ====================
    experiment: null,
    experiments: {},  // For multi-experiment comparison: { name: experimentData }
    activeExperiments: [],  // Names of experiments currently being compared
    loading: false,
    error: null,
    
    loadExperiment: async (nameOrUrl) => {
      set({ loading: true, error: null })
      try {
        const url = nameOrUrl.startsWith('http') 
          ? nameOrUrl 
          : `/data/${nameOrUrl}.json`
        
        const response = await fetch(url)
        if (!response.ok) throw new Error(`Failed to load: ${response.status}`)
        
        const data = await response.json()
        const processed = processExperimentData(data)
        
        set({ 
          experiment: processed, 
          loading: false,
          currentStep: processed.steps[0] || 0,
          maxStep: processed.steps[processed.steps.length - 1] || 0,
        })
      } catch (err) {
        set({ error: err.message, loading: false })
      }
    },
    
    loadFromFile: async (file) => {
      set({ loading: true, error: null })
      try {
        const text = await file.text()
        const data = JSON.parse(text)
        const processed = processExperimentData(data)
        const name = processed.metadata?.name || file.name.replace('.json', '')
        
        set(state => ({
          experiment: processed,
          experiments: { ...state.experiments, [name]: processed },
          activeExperiments: [name],
          loading: false,
          currentStep: processed.steps[0] || 0,
          maxStep: processed.steps[processed.steps.length - 1] || 0,
        }))
      } catch (err) {
        set({ error: err.message, loading: false })
      }
    },
    
    // Add experiment for comparison (without switching primary)
    addExperimentForComparison: async (file) => {
      try {
        const text = await file.text()
        const data = JSON.parse(text)
        const processed = processExperimentData(data)
        const name = processed.metadata?.name || file.name.replace('.json', '')
        
        set(state => ({
          experiments: { ...state.experiments, [name]: processed },
          activeExperiments: [...state.activeExperiments, name],
        }))
      } catch (err) {
        set({ error: err.message })
      }
    },
    
    toggleExperimentComparison: (name) => {
      set(state => {
        const active = state.activeExperiments.includes(name)
        return {
          activeExperiments: active
            ? state.activeExperiments.filter(n => n !== name)
            : [...state.activeExperiments, name]
        }
      })
    },
    
    removeExperiment: (name) => {
      set(state => {
        const { [name]: removed, ...rest } = state.experiments
        return {
          experiments: rest,
          activeExperiments: state.activeExperiments.filter(n => n !== name),
        }
      })
    },
    
    // ==================== TIMELINE ====================
    currentStep: 0,
    maxStep: 0,
    isPlaying: false,
    playbackSpeed: 1,
    
    setStep: (step) => {
      const { maxStep, experiment } = get()
      if (!experiment) return
      const validStep = Math.max(0, Math.min(step, maxStep))
      set({ currentStep: validStep })
    },
    
    nextStep: () => {
      const { currentStep, experiment } = get()
      if (!experiment) return
      const steps = experiment.steps
      const currentIdx = steps.indexOf(currentStep)
      if (currentIdx < steps.length - 1) {
        set({ currentStep: steps[currentIdx + 1] })
      } else {
        set({ isPlaying: false }) // Stop at end
      }
    },
    
    prevStep: () => {
      const { currentStep, experiment } = get()
      if (!experiment) return
      const steps = experiment.steps
      const currentIdx = steps.indexOf(currentStep)
      if (currentIdx > 0) {
        set({ currentStep: steps[currentIdx - 1] })
      }
    },
    
    jumpToStep: (targetStep) => {
      const { experiment } = get()
      if (!experiment) return
      const steps = experiment.steps
      // Find closest step
      const closest = steps.reduce((prev, curr) => 
        Math.abs(curr - targetStep) < Math.abs(prev - targetStep) ? curr : prev
      )
      set({ currentStep: closest })
    },
    
    togglePlay: () => set(state => ({ isPlaying: !state.isPlaying })),
    setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),
    
    // ==================== CURRENT DATA GETTERS ====================
    getCurrentScalars: () => {
      const { experiment, currentStep } = get()
      if (!experiment) return null
      return getStepData(experiment.history, currentStep)?.scalars || {}
    },
    
    getCurrentActivations: () => {
      const { experiment, currentStep } = get()
      if (!experiment) return null
      return getStepData(experiment.history, currentStep)?.activations || {}
    },
    
    getCurrentGradients: () => {
      const { experiment, currentStep } = get()
      if (!experiment) return null
      return getStepData(experiment.history, currentStep)?.gradients || {}
    },
    
    getCurrentWeights: () => {
      const { experiment, currentStep } = get()
      if (!experiment) return null
      return getStepData(experiment.history, currentStep)?.weights || {}
    },
    
    getCurrentSamples: () => {
      const { experiment, currentStep } = get()
      if (!experiment) return null
      return getStepData(experiment.history, currentStep)?.samples || {}
    },
    
    getCurrentGeometry: () => {
      const { experiment, currentStep } = get()
      if (!experiment) return null
      return getStepData(experiment.history, currentStep)?.geometry || {}
    },
    
    // Get full time series for a specific sentinel weight
    getSentinelTimeSeries: (layerName, sentinelIdx) => {
      const { experiment } = get()
      if (!experiment?.history) return []
      
      return experiment.history
        .filter(h => h.weights?.sentinels?.[layerName]?.[sentinelIdx] !== undefined)
        .map(h => ({
          step: h.step,
          value: h.weights.sentinels[layerName][sentinelIdx],
          gradient: h.weights.sentinel_gradients?.[layerName]?.[sentinelIdx],
        }))
    },
    
    // Get all sentinel indices for a layer
    getSentinelInfo: (layerName) => {
      const { experiment } = get()
      if (!experiment?.history) return null
      
      const firstWithSentinels = experiment.history.find(
        h => h.weights?.sentinels?.[layerName]
      )
      if (!firstWithSentinels) return null
      
      return {
        count: firstWithSentinels.weights.sentinels[layerName].length,
        layerName,
      }
    },
    
    // ==================== UI STATE ====================
    selectedLayers: [],
    selectedNeurons: {},
    selectedSamples: [],
    pinnedWeights: [],  // Array of { layer, index, label? }
    
    toggleLayer: (layerName) => set(state => {
      const selected = state.selectedLayers.includes(layerName)
        ? state.selectedLayers.filter(l => l !== layerName)
        : [...state.selectedLayers, layerName]
      return { selectedLayers: selected }
    }),
    
    selectAllLayers: () => {
      const { experiment } = get()
      if (!experiment) return
      const layerNames = Object.keys(experiment.layerIndex || {})
      set({ selectedLayers: layerNames })
    },
    
    clearSelectedLayers: () => set({ selectedLayers: [] }),
    
    setSelectedNeurons: (layerName, indices) => set(state => ({
      selectedNeurons: { ...state.selectedNeurons, [layerName]: indices }
    })),
    
    setSelectedSamples: (indices) => set({ selectedSamples: indices }),
    
    // Pin a specific weight for detailed tracking
    pinWeight: (layer, index, label = null) => set(state => {
      const exists = state.pinnedWeights.some(
        w => w.layer === layer && w.index === index
      )
      if (exists) return state
      return {
        pinnedWeights: [...state.pinnedWeights, { layer, index, label }]
      }
    }),
    
    unpinWeight: (layer, index) => set(state => ({
      pinnedWeights: state.pinnedWeights.filter(
        w => !(w.layer === layer && w.index === index)
      )
    })),
    
    clearPinnedWeights: () => set({ pinnedWeights: [] }),
    
    // ==================== PANEL SETTINGS ====================
    panelSettings: {
      loss: { showTrain: true, showTest: true, logScale: false },
      activations: { sortBy: 'frequency', filterDead: false, showHistogram: true },
      gradients: { showGlobal: true, showPerLayer: true, logScale: true },
      weights: { 
        showHistograms: false, 
        showSentinels: true,
        sentinelCount: 20,
        highlightNonMonotonic: true,  // Highlight weights with direction changes
      },
      samples: { showCorrectness: true, sortByLoss: false },
      geometry: { metric: 'l2', normalize: false, showLabels: true },
    },
    
    updatePanelSetting: (panel, key, value) => set(state => ({
      panelSettings: {
        ...state.panelSettings,
        [panel]: { ...state.panelSettings[panel], [key]: value }
      }
    })),
    
    // ==================== ANALYSIS HELPERS ====================
    // Find weights with non-monotonic trajectories (down-then-up or up-then-down)
    findNonMonotonicWeights: (layerName, minDirectionChanges = 2) => {
      const { experiment } = get()
      if (!experiment?.history) return []
      
      const stepsWithSentinels = experiment.history.filter(
        h => h.weights?.sentinels?.[layerName]
      )
      if (stepsWithSentinels.length < 10) return []
      
      const numSentinels = stepsWithSentinels[0].weights.sentinels[layerName].length
      const nonMonotonic = []
      
      for (let i = 0; i < numSentinels; i++) {
        const values = stepsWithSentinels.map(h => h.weights.sentinels[layerName][i])
        const directionChanges = countDirectionChanges(values)
        
        if (directionChanges >= minDirectionChanges) {
          nonMonotonic.push({
            index: i,
            directionChanges,
            trajectory: values,
            startValue: values[0],
            endValue: values[values.length - 1],
            minValue: Math.min(...values),
            maxValue: Math.max(...values),
          })
        }
      }
      
      return nonMonotonic.sort((a, b) => b.directionChanges - a.directionChanges)
    },
  }))
)

/**
 * Count significant direction changes in a time series.
 * A direction change is when the derivative changes sign.
 */
function countDirectionChanges(values, threshold = 0.01) {
  if (values.length < 3) return 0
  
  let changes = 0
  let prevDirection = 0  // -1 = decreasing, 0 = flat, 1 = increasing
  
  for (let i = 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1]
    const absDiff = Math.abs(diff)
    
    // Only count significant changes (above threshold * range)
    const range = Math.max(...values) - Math.min(...values)
    if (range === 0) return 0
    if (absDiff < threshold * range) continue
    
    const direction = diff > 0 ? 1 : -1
    
    if (prevDirection !== 0 && direction !== prevDirection) {
      changes++
    }
    prevDirection = direction
  }
  
  return changes
}

/**
 * Process raw experiment data for efficient access.
 */
function processExperimentData(raw) {
  const processed = {
    ...raw,
    steps: raw.steps || raw.history?.map(h => h.step) || [],
    layerIndex: {},
    scalarSeries: {},
    sentinelLayers: [],  // Which layers have sentinel tracking
  }
  
  // Build layer index
  if (raw.history && raw.history.length > 0) {
    const firstWithAct = raw.history.find(h => h.activations?.layers)
    if (firstWithAct) {
      processed.layerIndex = Object.keys(firstWithAct.activations.layers).reduce((acc, name) => {
        acc[name] = { name }
        return acc
      }, {})
    }
    
    // Find layers with sentinel tracking
    const firstWithSentinels = raw.history.find(h => h.weights?.sentinels)
    if (firstWithSentinels) {
      processed.sentinelLayers = Object.keys(firstWithSentinels.weights.sentinels)
    }
  }
  
  // Build scalar series
  if (raw.history) {
    const scalarKeys = new Set()
    raw.history.forEach(h => {
      if (h.scalars) Object.keys(h.scalars).forEach(k => scalarKeys.add(k))
    })
    
    scalarKeys.forEach(key => {
      processed.scalarSeries[key] = raw.history.map(h => ({
        step: h.step,
        value: h.scalars?.[key] ?? null
      })).filter(d => d.value !== null)
    })
  }
  
  return processed
}

// Selector hooks
export const useCurrentStep = () => useStore(state => state.currentStep)
export const useExperiment = () => useStore(state => state.experiment)
export const useIsPlaying = () => useStore(state => state.isPlaying)
export const useTimeline = () => useStore(state => ({
  step: state.currentStep,
  max: state.maxStep,
  playing: state.isPlaying,
  setStep: state.setStep,
  next: state.nextStep,
  prev: state.prevStep,
  toggle: state.togglePlay,
  jumpTo: state.jumpToStep,
}))

// Comparison selector
export const useExperimentComparison = () => useStore(state => ({
  experiments: state.experiments,
  active: state.activeExperiments,
  toggle: state.toggleExperimentComparison,
  remove: state.removeExperiment,
  add: state.addExperimentForComparison,
}))

// Analysis selectors
export const usePinnedWeights = () => useStore(state => state.pinnedWeights)
export const useNonMonotonicWeights = (layerName) => 
  useStore(state => state.findNonMonotonicWeights(layerName))
