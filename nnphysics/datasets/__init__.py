"""Dataset loaders and generators."""

from .mnist import load_mnist, load_cifar10
from .synthetic import (
    create_synthetic_regression,
    create_modular_arithmetic,
    create_sparse_parity,
    create_bigram_random_walk,
    sin_squared_sum,
    polynomial_interaction,
    sparse_linear,
)

__all__ = [
    "load_mnist",
    "load_cifar10",
    "create_synthetic_regression",
    "create_modular_arithmetic",
    "create_sparse_parity",
    "create_bigram_random_walk",
    "sin_squared_sum",
    "polynomial_interaction",
    "sparse_linear",
]
