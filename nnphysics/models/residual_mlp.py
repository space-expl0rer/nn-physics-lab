"""
Residual MLP - Transformer-style MLP with residual stream.

Architecture:
    x → [embed] → residual_stream
    residual_stream = residual_stream + mlp_block(residual_stream)  [repeated N times]
    residual_stream → [head] → output
"""

from typing import List, Optional
import torch
import torch.nn as nn
from .base import ObservableModule


class MLPBlock(nn.Module):
    """
    Single MLP block with residual connection.
    
    Structure: LayerNorm → Linear → Activation → Linear → Residual Add
    """
    
    def __init__(
        self, 
        d_model: int, 
        d_hidden: int,
        activation: str = "gelu",
        dropout: float = 0.0
    ):
        super().__init__()
        
        self.norm = nn.LayerNorm(d_model)
        self.fc1 = nn.Linear(d_model, d_hidden)
        self.fc2 = nn.Linear(d_hidden, d_model)
        self.dropout = nn.Dropout(dropout) if dropout > 0 else nn.Identity()
        
        # Activation function
        activations = {
            "relu": nn.ReLU(),
            "gelu": nn.GELU(),
            "silu": nn.SiLU(),
            "tanh": nn.Tanh(),
        }
        self.activation = activations.get(activation, nn.GELU())
        
        # Store pre-activation for observation
        self.pre_activation: Optional[torch.Tensor] = None
    
    def forward(self, x: torch.Tensor) -> torch.Tensor:
        residual = x
        x = self.norm(x)
        x = self.fc1(x)
        self.pre_activation = x.detach()  # Store for observation
        x = self.activation(x)
        x = self.dropout(x)
        x = self.fc2(x)
        return residual + x


class ResidualMLP(ObservableModule):
    """
    Transformer-style MLP with residual stream.
    
    Good for studying:
    - How representations evolve through layers
    - Residual stream dynamics
    - Feature learning in each block
    """
    
    def __init__(
        self,
        input_dim: int,
        output_dim: int,
        d_model: int = 128,
        d_hidden: int = 256,
        n_blocks: int = 4,
        activation: str = "gelu",
        dropout: float = 0.0
    ):
        super().__init__()
        
        self.input_dim = input_dim
        self.output_dim = output_dim
        self.d_model = d_model
        self.d_hidden = d_hidden
        self.n_blocks = n_blocks
        
        # Embedding layer
        self.embed = nn.Linear(input_dim, d_model)
        
        # MLP blocks
        self.blocks = nn.ModuleList([
            MLPBlock(d_model, d_hidden, activation, dropout)
            for _ in range(n_blocks)
        ])
        
        # Output head
        self.norm_out = nn.LayerNorm(d_model)
        self.head = nn.Linear(d_model, output_dim)
        
        # Initialize weights
        self._init_weights()
    
    def _init_weights(self):
        """Initialize weights with small values for stable training."""
        for module in self.modules():
            if isinstance(module, nn.Linear):
                nn.init.xavier_uniform_(module.weight, gain=0.1)
                if module.bias is not None:
                    nn.init.zeros_(module.bias)
    
    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # Flatten input if needed (e.g., images)
        if x.dim() > 2:
            x = x.view(x.size(0), -1)
        
        # Embed to residual stream
        x = self.embed(x)
        
        # Pass through blocks
        for block in self.blocks:
            x = block(x)
        
        # Output
        x = self.norm_out(x)
        x = self.head(x)
        
        return x
    
    def get_residual_stream(self, x: torch.Tensor) -> List[torch.Tensor]:
        """
        Get the residual stream state after each block.
        
        Returns list of tensors: [after_embed, after_block0, after_block1, ...]
        """
        if x.dim() > 2:
            x = x.view(x.size(0), -1)
        
        streams = []
        
        x = self.embed(x)
        streams.append(x.detach())
        
        for block in self.blocks:
            x = block(x)
            streams.append(x.detach())
        
        return streams


class SimpleMLP(ObservableModule):
    """
    Simple feedforward MLP without residual connections.
    
    For comparison with ResidualMLP.
    """
    
    def __init__(
        self,
        input_dim: int,
        output_dim: int,
        hidden_dims: List[int] = [256, 128],
        activation: str = "relu",
        dropout: float = 0.0
    ):
        super().__init__()
        
        layers = []
        prev_dim = input_dim
        
        activations = {
            "relu": nn.ReLU,
            "gelu": nn.GELU,
            "silu": nn.SiLU,
            "tanh": nn.Tanh,
        }
        act_class = activations.get(activation, nn.ReLU)
        
        for hidden_dim in hidden_dims:
            layers.append(nn.Linear(prev_dim, hidden_dim))
            layers.append(act_class())
            if dropout > 0:
                layers.append(nn.Dropout(dropout))
            prev_dim = hidden_dim
        
        layers.append(nn.Linear(prev_dim, output_dim))
        
        self.layers = nn.Sequential(*layers)
        
    def forward(self, x: torch.Tensor) -> torch.Tensor:
        if x.dim() > 2:
            x = x.view(x.size(0), -1)
        return self.layers(x)
