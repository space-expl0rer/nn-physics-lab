"""
Experiment - Container for logging and managing training experiments.

Handles:
- Aggregating observations from multiple observers
- Saving/loading experiment data
- Efficient serialization
"""

from typing import Dict, List, Optional, Any, Type
from dataclasses import dataclass, field, asdict
from pathlib import Path
import json
import time
import torch
import torch.nn as nn
import numpy as np

from .observers import (
    Observer, 
    ScalarObserver, 
    ActivationObserver, 
    GradientObserver,
    WeightObserver,
    SampleObserver,
    GeometryObserver,
    ObserverConfig
)


@dataclass
class ExperimentConfig:
    """Configuration for an experiment."""
    name: str
    model_class: str
    model_config: Dict[str, Any]
    dataset: str
    optimizer: str
    optimizer_config: Dict[str, Any]
    batch_size: int
    n_epochs: int
    seed: int = 42
    description: str = ""
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
    
    @classmethod
    def from_dict(cls, d: Dict[str, Any]) -> 'ExperimentConfig':
        return cls(**d)


@dataclass
class StepData:
    """Data logged at a single training step."""
    step: int
    timestamp: float
    scalars: Dict[str, float] = field(default_factory=dict)
    activations: Dict[str, Any] = field(default_factory=dict)
    gradients: Dict[str, Any] = field(default_factory=dict)
    weights: Dict[str, Any] = field(default_factory=dict)
    samples: Dict[str, Any] = field(default_factory=dict)
    geometry: Dict[str, Any] = field(default_factory=dict)


class Experiment:
    """
    Container for a training experiment.
    
    Usage:
        exp = Experiment("mnist_test")
        exp.add_observer(ScalarObserver())
        exp.add_observer(WeightObserver())
        
        # During training loop:
        exp.log_step(model, batch, outputs, step)
        
        # After training:
        exp.save()
    """
    
    def __init__(
        self, 
        name: str,
        save_dir: str = "experiments",
        config: Optional[ExperimentConfig] = None
    ):
        self.name = name
        self.save_dir = Path(save_dir)
        self.save_dir.mkdir(parents=True, exist_ok=True)
        
        self.config = config
        self.observers: List[Observer] = []
        self.history: List[StepData] = []
        
        self.start_time = time.time()
        self.metadata: Dict[str, Any] = {
            'name': name,
            'created_at': time.strftime('%Y-%m-%d %H:%M:%S'),
        }
    
    def add_observer(self, observer: Observer):
        """Add an observer to the experiment."""
        self.observers.append(observer)
    
    def add_default_observers(
        self,
        sample_indices: Optional[List[int]] = None,
        n_sentinels: int = 200
    ):
        """Add a standard set of observers."""
        self.add_observer(ScalarObserver())
        self.add_observer(ActivationObserver())
        self.add_observer(GradientObserver())
        self.add_observer(WeightObserver(n_sentinels=n_sentinels))
        
        if sample_indices:
            self.add_observer(SampleObserver(sample_indices))
            self.add_observer(GeometryObserver(sample_indices, log_every=10))
    
    def set_tracked_samples(self, x: torch.Tensor, y: torch.Tensor):
        """Set samples for SampleObserver and GeometryObserver."""
        for obs in self.observers:
            if isinstance(obs, (SampleObserver, GeometryObserver)):
                obs.set_samples(x, y)
    
    def set_architecture(self, model: nn.Module):
        """
        Extract and store architecture metadata from the model.
        
        This enables the Network Explorer to visualize the model structure.
        """
        layers = []
        total_params = 0
        
        for name, module in model.named_modules():
            if isinstance(module, nn.Linear):
                params = module.weight.numel() + (module.bias.numel() if module.bias is not None else 0)
                total_params += params
                layers.append({
                    'name': name,
                    'type': 'Linear',
                    'in_features': module.in_features,
                    'out_features': module.out_features,
                    'param_name': f'{name}.weight',
                    'params': params,
                })
            elif isinstance(module, (nn.ReLU, nn.GELU, nn.Tanh, nn.Sigmoid)):
                layers.append({
                    'name': name,
                    'type': 'Activation',
                    'activation': module.__class__.__name__,
                })
            elif isinstance(module, nn.LayerNorm):
                layers.append({
                    'name': name,
                    'type': 'LayerNorm',
                    'normalized_shape': list(module.normalized_shape),
                })
            elif isinstance(module, nn.Dropout):
                layers.append({
                    'name': name,
                    'type': 'Dropout',
                    'p': module.p,
                })
        
        # Try to get input/output shapes from config
        input_shape = None
        output_shape = None
        if self.config:
            if 'input_dim' in self.config.model_config:
                input_shape = str(self.config.model_config['input_dim'])
            if 'output_dim' in self.config.model_config:
                output_shape = str(self.config.model_config['output_dim'])
        
        self.metadata['architecture'] = {
            'layers': layers,
            'total_params': total_params,
            'input_shape': input_shape,
            'output_shape': output_shape,
        }
    
    def log_step(
        self,
        model: nn.Module,
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ):
        """Log observations for a single training step."""
        
        step_data = StepData(
            step=step,
            timestamp=time.time() - self.start_time
        )
        
        for observer in self.observers:
            if observer.should_log(step):
                obs_data = observer.observe(model, batch, outputs, step)
                
                if isinstance(observer, ScalarObserver):
                    step_data.scalars.update(obs_data)
                elif isinstance(observer, ActivationObserver):
                    step_data.activations = obs_data
                elif isinstance(observer, GradientObserver):
                    step_data.gradients = obs_data
                elif isinstance(observer, WeightObserver):
                    step_data.weights = obs_data
                elif isinstance(observer, SampleObserver):
                    step_data.samples = obs_data
                elif isinstance(observer, GeometryObserver):
                    step_data.geometry = obs_data
        
        self.history.append(step_data)
    
    def get_scalar_history(self, key: str) -> List[float]:
        """Get history of a scalar value."""
        return [
            step.scalars.get(key) 
            for step in self.history 
            if key in step.scalars
        ]
    
    def get_steps(self) -> List[int]:
        """Get list of all logged steps."""
        return [step.step for step in self.history]
    
    def save(self, filename: Optional[str] = None):
        """Save experiment to disk."""
        if filename is None:
            filename = f"{self.name}_{int(time.time())}.json"
        
        filepath = self.save_dir / filename
        
        # Convert to serializable format
        data = {
            'metadata': self.metadata,
            'config': self.config.to_dict() if self.config else None,
            'history': [self._step_to_dict(step) for step in self.history]
        }
        
        with open(filepath, 'w') as f:
            json.dump(data, f)
        
        print(f"Experiment saved to {filepath}")
        return filepath
    
    def _step_to_dict(self, step: StepData) -> Dict[str, Any]:
        """Convert StepData to dictionary."""
        return {
            'step': step.step,
            'timestamp': step.timestamp,
            'scalars': step.scalars,
            'activations': step.activations,
            'gradients': step.gradients,
            'weights': step.weights,
            'samples': step.samples,
            'geometry': step.geometry,
        }
    
    @classmethod
    def load(cls, filepath: str) -> 'Experiment':
        """Load experiment from disk."""
        with open(filepath, 'r') as f:
            data = json.load(f)
        
        exp = cls(
            name=data['metadata']['name'],
            config=ExperimentConfig.from_dict(data['config']) if data['config'] else None
        )
        exp.metadata = data['metadata']
        
        # Reconstruct history
        for step_dict in data['history']:
            step_data = StepData(
                step=step_dict['step'],
                timestamp=step_dict['timestamp'],
                scalars=step_dict.get('scalars', {}),
                activations=step_dict.get('activations', {}),
                gradients=step_dict.get('gradients', {}),
                weights=step_dict.get('weights', {}),
                samples=step_dict.get('samples', {}),
                geometry=step_dict.get('geometry', {}),
            )
            exp.history.append(step_data)
        
        return exp
    
    def to_frontend_format(self) -> Dict[str, Any]:
        """
        Convert experiment data to format optimized for frontend.
        
        Returns a structure that's easy to index by step and visualize.
        """
        # Build config dict for frontend (flatten optimizer settings)
        frontend_config = None
        if self.config:
            frontend_config = {
                'optimizer': self.config.optimizer,
                'learning_rate': self.config.optimizer_config.get('lr'),
                'weight_decay': self.config.optimizer_config.get('weight_decay', 0),
                'batch_size': self.config.batch_size,
                'd_model': self.config.model_config.get('d_model'),
                'n_blocks': self.config.model_config.get('n_blocks'),
                'total_params': self.metadata.get('architecture', {}).get('total_params'),
            }
        
        return {
            'metadata': self.metadata,
            'config': frontend_config,
            'architecture': self.metadata.get('architecture'),
            'steps': [step.step for step in self.history],
            'timestamps': [step.timestamp for step in self.history],
            'scalars': {
                key: [
                    step.scalars.get(key) 
                    for step in self.history
                ]
                for key in (self.history[0].scalars.keys() if self.history else [])
            },
            'history': [self._step_to_dict(step) for step in self.history],
        }


class ExperimentManager:
    """Manages multiple experiments for comparison."""
    
    def __init__(self, experiments_dir: str = "experiments"):
        self.experiments_dir = Path(experiments_dir)
    
    def list_experiments(self) -> List[str]:
        """List all saved experiments."""
        return [f.stem for f in self.experiments_dir.glob("*.json")]
    
    def load_experiment(self, name: str) -> Experiment:
        """Load an experiment by name."""
        filepath = self.experiments_dir / f"{name}.json"
        if not filepath.exists():
            # Try with timestamp pattern
            matches = list(self.experiments_dir.glob(f"{name}_*.json"))
            if matches:
                filepath = matches[-1]  # Most recent
            else:
                raise FileNotFoundError(f"Experiment {name} not found")
        return Experiment.load(str(filepath))
    
    def compare_experiments(
        self, 
        names: List[str], 
        metric: str = 'loss'
    ) -> Dict[str, List[float]]:
        """Compare a metric across multiple experiments."""
        results = {}
        for name in names:
            exp = self.load_experiment(name)
            results[name] = exp.get_scalar_history(metric)
        return results
