"""
NN Physics Lab - Visualize neural network internals during training.

A tool for understanding the "physics" of neural networks:
- How weights evolve during training
- Activation patterns and frequencies
- Gradient flow dynamics
- Representation geometry
"""

__version__ = "0.1.0"

from .logging.experiment import Experiment
from .training.trainer import Trainer

__all__ = ["Experiment", "Trainer"]
