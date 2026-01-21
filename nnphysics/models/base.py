"""
Base model classes with hooks for observation.

All models inherit from ObservableModule which provides:
- Forward hooks for activation logging
- Backward hooks for gradient logging
- Named access to all intermediate activations
"""

from typing import Dict, List, Optional, Callable, Any, Tuple
from collections import OrderedDict
import torch
import torch.nn as nn


class ActivationStore:
    """Stores activations during forward pass."""
    
    def __init__(self):
        self.activations: OrderedDict[str, torch.Tensor] = OrderedDict()
        self.gradients: OrderedDict[str, torch.Tensor] = OrderedDict()
        self._enabled = True
    
    def clear(self):
        self.activations.clear()
        self.gradients.clear()
    
    def enable(self):
        self._enabled = True
    
    def disable(self):
        self._enabled = False
    
    @property
    def enabled(self) -> bool:
        return self._enabled


class ObservableModule(nn.Module):
    """
    Base class for models that support observation.
    
    Automatically registers hooks on all submodules to capture
    activations and gradients.
    """
    
    def __init__(self):
        super().__init__()
        self.store = ActivationStore()
        self._hooks: List[torch.utils.hooks.RemovableHandle] = []
        self._hooks_registered = False
    
    def register_observation_hooks(self):
        """Register forward and backward hooks on all modules."""
        if self._hooks_registered:
            return
        
        for name, module in self.named_modules():
            if name == '':  # Skip root module
                continue
            
            # Forward hook to capture activations
            def make_forward_hook(layer_name: str):
                def hook(module, input, output):
                    if self.store.enabled:
                        # Handle tuple outputs (e.g., from attention)
                        if isinstance(output, tuple):
                            output = output[0]
                        self.store.activations[layer_name] = output.detach()
                return hook
            
            # Backward hook to capture gradients
            def make_backward_hook(layer_name: str):
                def hook(module, grad_input, grad_output):
                    if self.store.enabled:
                        if grad_output[0] is not None:
                            self.store.gradients[layer_name] = grad_output[0].detach()
                return hook
            
            h1 = module.register_forward_hook(make_forward_hook(name))
            h2 = module.register_full_backward_hook(make_backward_hook(name))
            self._hooks.extend([h1, h2])
        
        self._hooks_registered = True
    
    def remove_observation_hooks(self):
        """Remove all observation hooks."""
        for hook in self._hooks:
            hook.remove()
        self._hooks.clear()
        self._hooks_registered = False
    
    def get_activations(self) -> OrderedDict[str, torch.Tensor]:
        """Get all captured activations from last forward pass."""
        return self.store.activations
    
    def get_gradients(self) -> OrderedDict[str, torch.Tensor]:
        """Get all captured gradients from last backward pass."""
        return self.store.gradients
    
    def forward_with_intermediates(
        self, 
        x: torch.Tensor
    ) -> Tuple[torch.Tensor, OrderedDict[str, torch.Tensor]]:
        """
        Forward pass that returns both output and intermediate activations.
        """
        self.store.clear()
        self.store.enable()
        output = self.forward(x)
        return output, self.store.activations.copy()


class SentinelWeights:
    """
    Tracks a fixed sample of weights across training.
    
    At initialization, randomly selects weight indices to track.
    These same weights are tracked every step for microscopic dynamics.
    """
    
    def __init__(
        self, 
        model: nn.Module, 
        n_sentinels: int = 200,
        seed: int = 42
    ):
        self.n_sentinels = n_sentinels
        self.sentinel_indices: Dict[str, torch.Tensor] = {}
        
        # Use seeded RNG for reproducibility
        rng = torch.Generator()
        rng.manual_seed(seed)
        
        # Select random indices for each parameter
        total_selected = 0
        param_sizes = []
        
        for name, param in model.named_parameters():
            if param.requires_grad:
                param_sizes.append((name, param.numel()))
        
        total_params = sum(size for _, size in param_sizes)
        
        # Distribute sentinels proportionally to parameter sizes
        for name, size in param_sizes:
            n_from_this = max(1, int(n_sentinels * size / total_params))
            n_from_this = min(n_from_this, size)  # Can't select more than exist
            
            indices = torch.randperm(size, generator=rng)[:n_from_this]
            self.sentinel_indices[name] = indices
            total_selected += n_from_this
        
        self.total_sentinels = total_selected
    
    def get_sentinel_values(self, model: nn.Module) -> Dict[str, torch.Tensor]:
        """Extract current values of all sentinel weights."""
        values = {}
        for name, param in model.named_parameters():
            if name in self.sentinel_indices:
                flat = param.detach().view(-1)
                values[name] = flat[self.sentinel_indices[name]].cpu()
        return values
    
    def get_sentinel_gradients(self, model: nn.Module) -> Dict[str, torch.Tensor]:
        """Extract current gradients of all sentinel weights."""
        gradients = {}
        for name, param in model.named_parameters():
            if name in self.sentinel_indices and param.grad is not None:
                flat = param.grad.detach().view(-1)
                gradients[name] = flat[self.sentinel_indices[name]].cpu()
        return gradients
