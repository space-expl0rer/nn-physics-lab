"""
Synthetic dataset generators.

Allows creating datasets with known mathematical structure
for controlled experiments.
"""

from typing import Callable, Tuple, Optional
import torch
from torch.utils.data import DataLoader, TensorDataset
import math


def create_synthetic_regression(
    func: Callable[[torch.Tensor], torch.Tensor],
    n_samples: int = 1000,
    input_dim: int = 10,
    noise_std: float = 0.0,
    x_range: Tuple[float, float] = (-1.0, 1.0),
    batch_size: int = 64,
    seed: int = 42
) -> Tuple[DataLoader, torch.Tensor, torch.Tensor]:
    """
    Create a synthetic regression dataset.
    
    Args:
        func: Function mapping input tensor to target
        n_samples: Number of samples to generate
        input_dim: Dimension of input
        noise_std: Standard deviation of Gaussian noise added to targets
        x_range: Range for input values
        batch_size: Batch size for DataLoader
        seed: Random seed
    
    Example:
        # Ziming's feature learning setup: y = sum(sin^2(f*x_i))
        def target_func(x):
            f = 10.0
            return torch.sum(torch.sin(f * x) ** 2, dim=-1)
        
        loader, x, y = create_synthetic_regression(target_func, input_dim=10)
    """
    torch.manual_seed(seed)
    
    # Generate inputs
    x = torch.rand(n_samples, input_dim) * (x_range[1] - x_range[0]) + x_range[0]
    
    # Compute targets
    y = func(x)
    
    # Add noise
    if noise_std > 0:
        y = y + torch.randn_like(y) * noise_std
    
    dataset = TensorDataset(x, y)
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=True)
    
    return loader, x, y


def create_modular_arithmetic(
    operation: str = "add",
    modulus: int = 97,
    n_train: int = 1000,
    batch_size: int = 64,
    seed: int = 42
) -> Tuple[DataLoader, DataLoader, torch.Tensor, torch.Tensor]:
    """
    Create modular arithmetic dataset for grokking experiments.
    
    Args:
        operation: "add", "subtract", "multiply"
        modulus: The modulus for the operation
        n_train: Number of training samples
        batch_size: Batch size
        seed: Random seed
    
    Returns:
        train_loader, test_loader, train_x, train_y
    """
    torch.manual_seed(seed)
    
    # All possible (a, b) pairs
    a = torch.arange(modulus).repeat(modulus)
    b = torch.arange(modulus).repeat_interleave(modulus)
    
    # Compute targets
    if operation == "add":
        y = (a + b) % modulus
    elif operation == "subtract":
        y = (a - b) % modulus
    elif operation == "multiply":
        y = (a * b) % modulus
    else:
        raise ValueError(f"Unknown operation: {operation}")
    
    # Stack inputs as one-hot encoded pairs
    x = torch.stack([a, b], dim=-1)
    
    # Random train/test split
    n_total = modulus * modulus
    perm = torch.randperm(n_total)
    train_idx = perm[:n_train]
    test_idx = perm[n_train:]
    
    train_x, train_y = x[train_idx], y[train_idx]
    test_x, test_y = x[test_idx], y[test_idx]
    
    train_loader = DataLoader(
        TensorDataset(train_x, train_y),
        batch_size=batch_size,
        shuffle=True
    )
    test_loader = DataLoader(
        TensorDataset(test_x, test_y),
        batch_size=batch_size,
        shuffle=False
    )
    
    return train_loader, test_loader, train_x, train_y


def create_sparse_parity(
    n_bits: int = 20,
    k: int = 3,
    n_samples: int = 10000,
    batch_size: int = 64,
    seed: int = 42
) -> Tuple[DataLoader, torch.Tensor, torch.Tensor]:
    """
    Create sparse parity dataset.
    
    Target is XOR of k randomly selected bits.
    This is a classic hard learning problem.
    
    Args:
        n_bits: Total number of input bits
        k: Number of bits involved in parity
        n_samples: Number of samples
        batch_size: Batch size
        seed: Random seed
    """
    torch.manual_seed(seed)
    
    # Select which bits to use for parity
    parity_bits = torch.randperm(n_bits)[:k]
    
    # Generate random binary inputs
    x = torch.randint(0, 2, (n_samples, n_bits)).float()
    
    # Compute parity of selected bits
    y = x[:, parity_bits].sum(dim=-1) % 2
    
    dataset = TensorDataset(x, y.long())
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=True)
    
    return loader, x, y


def create_bigram_random_walk(
    vocab_size: int = 10,
    seq_length: int = 100,
    n_sequences: int = 1000,
    bidirectional: bool = True,
    batch_size: int = 64,
    seed: int = 42
) -> Tuple[DataLoader, torch.Tensor, torch.Tensor]:
    """
    Create random walk on a circle dataset (Ziming's bigram setup).
    
    Each position can move to its neighbors on a circular graph.
    
    Args:
        vocab_size: Number of positions on the circle
        seq_length: Length of each sequence
        n_sequences: Number of sequences
        bidirectional: If True, can move left or right; if False, only right
        batch_size: Batch size
        seed: Random seed
    """
    torch.manual_seed(seed)
    
    sequences = []
    targets = []
    
    for _ in range(n_sequences):
        # Random starting position
        pos = torch.randint(0, vocab_size, (1,)).item()
        seq = [pos]
        
        for _ in range(seq_length - 1):
            if bidirectional:
                # Move left or right
                direction = torch.randint(0, 2, (1,)).item() * 2 - 1
            else:
                # Only move right
                direction = 1
            
            pos = (pos + direction) % vocab_size
            seq.append(pos)
        
        sequences.append(torch.tensor(seq[:-1]))  # Input
        targets.append(torch.tensor(seq[1:]))  # Target (next position)
    
    x = torch.stack(sequences)
    y = torch.stack(targets)
    
    # For bigram modeling, we flatten to (batch, 1) -> next token pairs
    x_flat = x.view(-1, 1)  # Each input is a single token
    y_flat = y.view(-1)      # Target is the next token
    
    dataset = TensorDataset(x_flat, y_flat)
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=True)
    
    return loader, x_flat, y_flat


# Common synthetic target functions
def sin_squared_sum(x: torch.Tensor, f: float = 10.0) -> torch.Tensor:
    """y = sum(sin^2(f*x_i)) - Ziming's feature learning function."""
    return torch.sum(torch.sin(f * x) ** 2, dim=-1)


def polynomial_interaction(x: torch.Tensor, degree: int = 2) -> torch.Tensor:
    """Polynomial with interactions up to given degree."""
    result = torch.zeros(x.size(0))
    for i in range(x.size(-1)):
        result = result + x[:, i] ** degree
        if i > 0:
            result = result + x[:, i] * x[:, i-1]
    return result


def sparse_linear(x: torch.Tensor, k: int = 5) -> torch.Tensor:
    """Only first k dimensions matter."""
    return x[:, :k].sum(dim=-1)
