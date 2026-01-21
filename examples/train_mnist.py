#!/usr/bin/env python3
"""
Example: Train ResidualMLP on MNIST with full observation logging.

This script demonstrates:
1. Setting up a model with observation hooks
2. Configuring observers (scalars, activations, gradients, weights, samples)
3. Running training with logging
4. Exporting data for the frontend

Usage:
    python examples/train_mnist.py
"""

import sys
sys.path.insert(0, '.')

import torch
import torch.nn as nn
import random
import numpy as np

from nnphysics.models import ResidualMLP
from nnphysics.datasets import load_mnist
from nnphysics.logging import (
    Experiment,
    ExperimentConfig,
    ScalarObserver,
    ActivationObserver,
    GradientObserver,
    WeightObserver,
    SampleObserver,
    GeometryObserver,
)
from nnphysics.training import Trainer, create_optimizer
from nnphysics.server import export_for_frontend


def set_seed(seed: int = 42):
    """Set random seeds for reproducibility."""
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def main():
    # Configuration
    SEED = 42
    BATCH_SIZE = 128
    N_EPOCHS = 3  # ~200 steps is enough for MNIST to plateau
    LR = 1e-3
    D_MODEL = 64
    D_HIDDEN = 128
    N_BLOCKS = 3
    
    set_seed(SEED)
    
    print("Loading MNIST...")
    train_loader, train_x, train_y = load_mnist(
        batch_size=BATCH_SIZE,
        train=True,
        subset_size=10000  # Use subset for faster iteration
    )
    test_loader, test_x, test_y = load_mnist(
        batch_size=BATCH_SIZE,
        train=False
    )
    
    print(f"Train samples: {len(train_x)}, Test samples: {len(test_x)}")
    
    # Create model
    model = ResidualMLP(
        input_dim=784,  # MNIST flattened
        output_dim=10,  # 10 classes
        d_model=D_MODEL,
        d_hidden=D_HIDDEN,
        n_blocks=N_BLOCKS,
        activation="gelu"
    )
    
    print(f"Model parameters: {sum(p.numel() for p in model.parameters()):,}")
    
    # Create optimizer
    optimizer = create_optimizer(model, name="adam", lr=LR, weight_decay=1e-4)
    
    # Create experiment with configuration
    config = ExperimentConfig(
        name="mnist_residual_mlp",
        model_class="ResidualMLP",
        model_config={
            "d_model": D_MODEL,
            "d_hidden": D_HIDDEN,
            "n_blocks": N_BLOCKS,
            "activation": "gelu",
            "input_dim": 784,
            "output_dim": 10,
        },
        dataset="MNIST",
        optimizer="Adam",
        optimizer_config={"lr": LR, "weight_decay": 1e-4},
        batch_size=BATCH_SIZE,
        n_epochs=N_EPOCHS,
        seed=SEED,
        description="ResidualMLP trained on MNIST subset with full logging"
    )
    
    experiment = Experiment(
        name="mnist_residual_mlp",
        save_dir="experiments",
        config=config
    )
    
    # Store architecture for Network Explorer visualization
    experiment.set_architecture(model)
    
    # Select samples to track (5-10 from different classes)
    sample_indices = []
    for digit in range(10):
        digit_indices = (train_y == digit).nonzero(as_tuple=True)[0]
        if len(digit_indices) > 0:
            sample_indices.append(digit_indices[0].item())
    sample_indices = sample_indices[:10]  # At most 10
    
    print(f"Tracking {len(sample_indices)} samples: {sample_indices}")
    
    # Add observers
    experiment.add_observer(ScalarObserver())
    experiment.add_observer(ActivationObserver())
    experiment.add_observer(GradientObserver())
    experiment.add_observer(WeightObserver(n_sentinels=200, track_histograms_every=50))
    experiment.add_observer(SampleObserver(sample_indices))
    experiment.add_observer(GeometryObserver(sample_indices, log_every=50))
    
    # Set tracked samples
    experiment.set_tracked_samples(train_x, train_y)
    
    # Create trainer
    trainer = Trainer(
        model=model,
        optimizer=optimizer,
        experiment=experiment,
        loss_fn=nn.CrossEntropyLoss(),
        device="auto"
    )
    
    print(f"\nTraining on: {trainer.device}")
    print(f"Epochs: {N_EPOCHS}")
    print("-" * 50)
    
    # Train
    trainer.train(
        train_loader=train_loader,
        n_epochs=N_EPOCHS,
        log_every=1,  # Log every step
        val_loader=test_loader,
        save_every=N_EPOCHS  # Save at end
    )
    
    print("-" * 50)
    print(f"Training complete! Logged {len(experiment.history)} steps")
    
    # Final save
    saved_path = experiment.save()
    
    # Export for frontend
    try:
        export_for_frontend(experiment, "frontend/public/data")
    except Exception as e:
        print(f"Note: Could not export to frontend directory: {e}")
    
    print(f"\nExperiment saved to: {saved_path}")
    print("To visualize, start the React frontend:")
    print("  cd frontend && npm start")


if __name__ == "__main__":
    main()
