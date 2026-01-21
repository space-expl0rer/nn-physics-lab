"""
Observers - Modular logging components.

Each observer captures specific aspects of training:
- ScalarObserver: Loss, learning rate, etc.
- ActivationObserver: Activation statistics per layer
- GradientObserver: Gradient statistics
- WeightObserver: Weight statistics and sentinel tracking
- SampleObserver: Per-sample loss tracking
- GeometryObserver: Pairwise distances, representation geometry
"""

from abc import ABC, abstractmethod
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field
from collections import OrderedDict
import torch
import torch.nn as nn
import numpy as np


@dataclass
class ObserverConfig:
    """Configuration for observers."""
    log_every: int = 1  # Log every N steps
    histogram_bins: int = 64
    percentiles: Tuple[float, ...] = (0.0, 0.1, 1.0, 5.0, 25.0, 50.0, 75.0, 95.0, 99.0, 99.9, 100.0)


class Observer(ABC):
    """Base class for all observers."""
    
    def __init__(self, config: Optional[ObserverConfig] = None):
        self.config = config or ObserverConfig()
        self._step = 0
    
    @abstractmethod
    def observe(
        self, 
        model: nn.Module, 
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ) -> Dict[str, Any]:
        """
        Observe the current state and return logged data.
        
        Args:
            model: The neural network
            batch: Current batch {'x': inputs, 'y': targets}
            outputs: Model outputs {'logits': ..., 'loss': ...}
            step: Current training step
        
        Returns:
            Dictionary of observations
        """
        pass
    
    def should_log(self, step: int) -> bool:
        """Check if we should log at this step."""
        return step % self.config.log_every == 0


class ScalarObserver(Observer):
    """Observes scalar values: loss, accuracy, learning rate."""
    
    def observe(
        self, 
        model: nn.Module,
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ) -> Dict[str, Any]:
        
        data = {
            'step': step,
            'loss': outputs['loss'].item(),
        }
        
        # Add accuracy for classification
        if 'logits' in outputs and 'y' in batch:
            logits = outputs['logits']
            targets = batch['y']
            if logits.dim() > 1 and logits.size(-1) > 1:  # Classification
                preds = logits.argmax(dim=-1)
                data['accuracy'] = (preds == targets).float().mean().item()
        
        return data


class ActivationObserver(Observer):
    """
    Observes activation statistics per layer.
    
    Tracks:
    - Mean, std, min, max per layer
    - Fraction of dead neurons (always zero for ReLU)
    - Fraction of saturated neurons
    - Activation frequency per neuron
    """
    
    def __init__(self, config: Optional[ObserverConfig] = None):
        super().__init__(config)
        # Track activation frequencies across batches
        self.activation_counts: Dict[str, torch.Tensor] = {}
        self.total_samples = 0
    
    def observe(
        self,
        model: nn.Module,
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ) -> Dict[str, Any]:
        
        if not hasattr(model, 'get_activations'):
            return {}
        
        activations = model.get_activations()
        batch_size = batch['x'].size(0)
        self.total_samples += batch_size
        
        data = {
            'step': step,
            'layers': {}
        }
        
        for name, act in activations.items():
            layer_data = self._compute_activation_stats(act, name, batch_size)
            data['layers'][name] = layer_data
        
        return data
    
    def _compute_activation_stats(
        self, 
        act: torch.Tensor, 
        name: str,
        batch_size: int
    ) -> Dict[str, Any]:
        """Compute statistics for a single layer's activations."""
        
        # Flatten to (batch, neurons)
        if act.dim() > 2:
            act = act.view(act.size(0), -1)
        elif act.dim() == 1:
            act = act.unsqueeze(0)
        
        # Basic statistics
        stats = {
            'mean': act.mean().item(),
            'std': act.std().item(),
            'min': act.min().item(),
            'max': act.max().item(),
            'shape': list(act.shape),
        }
        
        # Dead neurons (never activated in this batch)
        # For ReLU-like activations
        is_active = (act > 0).float()
        activation_rate = is_active.mean(dim=0)  # Per neuron
        
        stats['dead_fraction'] = (activation_rate == 0).float().mean().item()
        stats['saturated_fraction'] = (activation_rate == 1).float().mean().item()
        
        # Track cumulative activation frequencies
        if name not in self.activation_counts:
            self.activation_counts[name] = torch.zeros(act.size(-1))
        
        # Count how many times each neuron was active
        self.activation_counts[name] += is_active.sum(dim=0).cpu()
        
        # Compute activation frequency (fraction of samples where neuron is active)
        stats['activation_frequencies'] = (
            self.activation_counts[name] / self.total_samples
        ).tolist()
        
        # Norm of activations per sample
        norms = act.norm(dim=-1)
        stats['norm_mean'] = norms.mean().item()
        stats['norm_std'] = norms.std().item()
        
        return stats
    
    def reset_frequencies(self):
        """Reset cumulative activation frequency tracking."""
        self.activation_counts.clear()
        self.total_samples = 0


class GradientObserver(Observer):
    """
    Observes gradient statistics.
    
    Tracks:
    - Global gradient norm
    - Per-layer gradient norms and statistics
    - Gradient flow (ratio of gradient norms between layers)
    """
    
    def observe(
        self,
        model: nn.Module,
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ) -> Dict[str, Any]:
        
        data = {
            'step': step,
            'layers': {},
        }
        
        # Global gradient norm
        total_norm = 0.0
        for p in model.parameters():
            if p.grad is not None:
                total_norm += p.grad.data.norm(2).item() ** 2
        data['global_norm'] = total_norm ** 0.5
        
        # Per-parameter gradient stats
        for name, param in model.named_parameters():
            if param.grad is not None:
                grad = param.grad.data
                layer_data = {
                    'norm': grad.norm(2).item(),
                    'mean': grad.mean().item(),
                    'std': grad.std().item(),
                    'min': grad.min().item(),
                    'max': grad.max().item(),
                    'shape': list(grad.shape),
                }
                
                # Percentiles (move to same device as gradient)
                flat = grad.view(-1)
                percentiles = torch.tensor(self.config.percentiles, device=grad.device) / 100.0
                layer_data['percentiles'] = torch.quantile(
                    flat.float(), percentiles
                ).cpu().tolist()
                
                data['layers'][name] = layer_data
        
        # Activation gradients (if model supports it)
        if hasattr(model, 'get_gradients'):
            act_grads = model.get_gradients()
            for name, grad in act_grads.items():
                key = f"act_{name}"
                data['layers'][key] = {
                    'norm': grad.norm(2).item(),
                    'mean': grad.mean().item(),
                    'std': grad.std().item(),
                }
        
        return data


class WeightObserver(Observer):
    """
    Observes weight statistics and sentinel weights.
    
    Tracks:
    - Per-layer weight statistics
    - Sentinel weights (specific weights tracked across training)
    - Weight change rates
    """
    
    def __init__(
        self, 
        config: Optional[ObserverConfig] = None,
        n_sentinels: int = 200,
        track_histograms_every: int = 10
    ):
        super().__init__(config)
        self.n_sentinels = n_sentinels
        self.track_histograms_every = track_histograms_every
        self.sentinels = None
        self.prev_weights: Dict[str, torch.Tensor] = {}
    
    def initialize_sentinels(self, model: nn.Module):
        """Initialize sentinel weight tracking."""
        from ..models.base import SentinelWeights
        self.sentinels = SentinelWeights(model, self.n_sentinels)
    
    def observe(
        self,
        model: nn.Module,
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ) -> Dict[str, Any]:
        
        # Initialize sentinels on first call
        if self.sentinels is None:
            self.initialize_sentinels(model)
        
        data = {
            'step': step,
            'layers': {},
            'sentinels': {},
        }
        
        # Per-layer weight statistics
        for name, param in model.named_parameters():
            weight = param.data
            layer_data = {
                'norm': weight.norm(2).item(),
                'mean': weight.mean().item(),
                'std': weight.std().item(),
                'min': weight.min().item(),
                'max': weight.max().item(),
                'shape': list(weight.shape),
            }
            
            # Weight change since last observation
            if name in self.prev_weights:
                delta = (weight.cpu() - self.prev_weights[name]).norm(2).item()
                layer_data['delta_norm'] = delta
            
            # Histogram (less frequently)
            if step % self.track_histograms_every == 0:
                flat = weight.view(-1).cpu()
                hist, bin_edges = np.histogram(
                    flat.detach().numpy(), 
                    bins=self.config.histogram_bins
                )
                layer_data['histogram'] = {
                    'counts': hist.tolist(),
                    'bin_edges': bin_edges.tolist(),
                }
            
            data['layers'][name] = layer_data
            self.prev_weights[name] = weight.clone().cpu()
        
        # Sentinel weights (every step)
        sentinel_values = self.sentinels.get_sentinel_values(model)
        for name, values in sentinel_values.items():
            data['sentinels'][name] = values.tolist()
        
        # Sentinel gradients
        sentinel_grads = self.sentinels.get_sentinel_gradients(model)
        data['sentinel_gradients'] = {}
        for name, grads in sentinel_grads.items():
            data['sentinel_gradients'][name] = grads.tolist()
        
        return data


class SampleObserver(Observer):
    """
    Observes per-sample losses for a fixed set of samples.
    
    Useful for understanding:
    - Which samples are learned first/last
    - Memorization dynamics
    - Sample difficulty
    """
    
    def __init__(
        self, 
        sample_indices: List[int],
        config: Optional[ObserverConfig] = None
    ):
        super().__init__(config)
        self.sample_indices = sample_indices
        self.samples_x: Optional[torch.Tensor] = None
        self.samples_y: Optional[torch.Tensor] = None
    
    def set_samples(self, x: torch.Tensor, y: torch.Tensor):
        """Set the fixed samples to track."""
        self.samples_x = x[self.sample_indices].clone()
        self.samples_y = y[self.sample_indices].clone()
    
    def observe(
        self,
        model: nn.Module,
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ) -> Dict[str, Any]:
        
        if self.samples_x is None:
            return {'step': step, 'sample_losses': []}
        
        # Compute loss for tracked samples
        model.eval()
        with torch.no_grad():
            device = next(model.parameters()).device
            x = self.samples_x.to(device)
            y = self.samples_y.to(device)
            
            logits = model(x)
            
            # Per-sample cross-entropy loss
            if logits.dim() > 1 and logits.size(-1) > 1:
                losses = nn.functional.cross_entropy(
                    logits, y, reduction='none'
                )
            else:
                losses = nn.functional.mse_loss(
                    logits.squeeze(), y.float(), reduction='none'
                )
            
            # Predictions
            if logits.dim() > 1 and logits.size(-1) > 1:
                preds = logits.argmax(dim=-1)
                correct = (preds == y).tolist()
            else:
                correct = [None] * len(y)
        
        model.train()
        
        return {
            'step': step,
            'sample_losses': losses.cpu().tolist(),
            'sample_correct': correct,
            'sample_indices': self.sample_indices,
        }


class GeometryObserver(Observer):
    """
    Observes representation geometry.
    
    Tracks:
    - Pairwise distances between tracked samples in each layer
    - Representation norms
    - Inter-class vs intra-class distances
    """
    
    def __init__(
        self,
        sample_indices: List[int],
        config: Optional[ObserverConfig] = None,
        log_every: int = 10
    ):
        super().__init__(config)
        self.sample_indices = sample_indices
        self.config.log_every = log_every
        self.samples_x: Optional[torch.Tensor] = None
        self.samples_y: Optional[torch.Tensor] = None
    
    def set_samples(self, x: torch.Tensor, y: torch.Tensor):
        """Set the fixed samples for geometry tracking."""
        self.samples_x = x[self.sample_indices].clone()
        self.samples_y = y[self.sample_indices].clone()
    
    def observe(
        self,
        model: nn.Module,
        batch: Dict[str, torch.Tensor],
        outputs: Dict[str, torch.Tensor],
        step: int
    ) -> Dict[str, Any]:
        
        if self.samples_x is None or not self.should_log(step):
            return {}
        
        model.eval()
        with torch.no_grad():
            device = next(model.parameters()).device
            x = self.samples_x.to(device)
            
            # Get intermediate activations
            if hasattr(model, 'store'):
                model.store.clear()
                model.store.enable()
            
            _ = model(x)
            
            if hasattr(model, 'get_activations'):
                activations = model.get_activations()
            else:
                activations = {}
        
        model.train()
        
        data = {
            'step': step,
            'layers': {},
        }
        
        # Compute pairwise distances in each layer
        for name, act in activations.items():
            # Flatten to (n_samples, features)
            if act.dim() > 2:
                act = act.view(act.size(0), -1)
            
            # Pairwise L2 distances
            distances = torch.cdist(act, act, p=2).cpu()
            
            data['layers'][name] = {
                'pairwise_distances': distances.tolist(),
                'norms': act.norm(dim=-1).cpu().tolist(),
            }
        
        # Also include input space distances
        x_flat = x.view(x.size(0), -1)
        input_distances = torch.cdist(x_flat, x_flat, p=2).cpu()
        data['input_distances'] = input_distances.tolist()
        data['sample_labels'] = self.samples_y.tolist()
        
        return data


# Note: SentinelWeights is imported in WeightObserver.initialize_sentinels
# to avoid circular imports
