#!/usr/bin/env python3
"""
Example: Compare different optimizers on MNIST.

This script trains the same architecture with different optimizers
and saves experiments that can be compared in the frontend.

Usage:
    python examples/compare_optimizers.py
"""

import sys
sys.path.insert(0, '.')

import torch
import torch.nn as nn
import random
import numpy as np
from pathlib import Path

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


def train_with_config(
    name: str,
    optimizer_name: str,
    lr: float,
    weight_decay: float,
    **optimizer_kwargs
):
    """Train a model with specific configuration and return the experiment."""
    
    # Configuration
    SEED = 42
    BATCH_SIZE = 128
    N_EPOCHS = 3
    D_MODEL = 64
    D_HIDDEN = 128
    N_BLOCKS = 3
    
    set_seed(SEED)
    
    print(f"\n{'='*60}")
    print(f"Training: {name}")
    print(f"  Optimizer: {optimizer_name}, LR: {lr}, WD: {weight_decay}")
    print(f"{'='*60}")
    
    # Load data
    train_loader, train_x, train_y = load_mnist(
        batch_size=BATCH_SIZE,
        train=True,
        subset_size=5000  # Smaller for faster comparison
    )
    test_loader, test_x, test_y = load_mnist(
        batch_size=BATCH_SIZE,
        train=False,
        subset_size=1000
    )
    
    # Create model (fresh for each run)
    set_seed(SEED)  # Reset seed for identical initialization
    model = ResidualMLP(
        input_dim=784,
        output_dim=10,
        d_model=D_MODEL,
        d_hidden=D_HIDDEN,
        n_blocks=N_BLOCKS,
        activation="gelu"
    )
    
    # Create optimizer
    optimizer = create_optimizer(
        model, 
        name=optimizer_name, 
        lr=lr, 
        weight_decay=weight_decay,
        **optimizer_kwargs
    )
    
    # Create experiment
    config = ExperimentConfig(
        name=name,
        model_class="ResidualMLP",
        model_config={
            "d_model": D_MODEL,
            "d_hidden": D_HIDDEN,
            "n_blocks": N_BLOCKS,
        },
        dataset="MNIST",
        optimizer=optimizer_name,
        optimizer_config={"lr": lr, "weight_decay": weight_decay, **optimizer_kwargs},
        batch_size=BATCH_SIZE,
        n_epochs=N_EPOCHS,
        seed=SEED,
        description=f"ResidualMLP with {optimizer_name} optimizer"
    )
    
    experiment = Experiment(name=name, save_dir="experiments", config=config)
    
    # Track same samples across all experiments
    sample_indices = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900]
    
    # Add observers
    experiment.add_observer(ScalarObserver())
    experiment.add_observer(ActivationObserver())
    experiment.add_observer(GradientObserver())
    experiment.add_observer(WeightObserver(n_sentinels=100, track_histograms_every=20))
    experiment.add_observer(SampleObserver(sample_indices))
    experiment.add_observer(GeometryObserver(sample_indices, log_every=20))
    experiment.set_tracked_samples(train_x, train_y)
    
    # Create trainer
    trainer = Trainer(
        model=model,
        optimizer=optimizer,
        experiment=experiment,
        loss_fn=nn.CrossEntropyLoss(),
        device="auto"
    )
    
    # Train
    trainer.train(
        train_loader=train_loader,
        n_epochs=N_EPOCHS,
        log_every=1,
        val_loader=test_loader,
        save_every=N_EPOCHS
    )
    
    # Save and export
    experiment.save()
    try:
        export_for_frontend(experiment, "frontend/public/data")
    except Exception as e:
        print(f"Note: Could not export to frontend: {e}")
    
    return experiment


def main():
    # Ensure output directory exists
    Path("experiments").mkdir(exist_ok=True)
    Path("frontend/public/data").mkdir(parents=True, exist_ok=True)
    
    # Define optimizer configurations to compare
    configs = [
        {
            "name": "sgd_baseline",
            "optimizer_name": "sgd",
            "lr": 0.01,
            "weight_decay": 0.0,
            "momentum": 0.9,
        },
        {
            "name": "sgd_with_wd",
            "optimizer_name": "sgd",
            "lr": 0.01,
            "weight_decay": 1e-4,
            "momentum": 0.9,
        },
        {
            "name": "adam_baseline",
            "optimizer_name": "adam",
            "lr": 1e-3,
            "weight_decay": 0.0,
        },
        {
            "name": "adamw_with_wd",
            "optimizer_name": "adamw",
            "lr": 1e-3,
            "weight_decay": 1e-2,
        },
        {
            "name": "adam_high_lr",
            "optimizer_name": "adam",
            "lr": 3e-3,
            "weight_decay": 0.0,
        },
    ]
    
    experiments = []
    for config in configs:
        exp = train_with_config(**config)
        experiments.append(exp)
    
    print("\n" + "="*60)
    print("Comparison complete!")
    print("="*60)
    print(f"\nTrained {len(experiments)} experiments:")
    for exp in experiments:
        final_loss = exp.get_scalar_history('loss')[-1] if exp.get_scalar_history('loss') else None
        final_acc = exp.get_scalar_history('accuracy')[-1] if exp.get_scalar_history('accuracy') else None
        print(f"  - {exp.name}: loss={final_loss:.4f}, acc={final_acc*100:.1f}%")
    
    print("\nTo compare in the visualizer:")
    print("  1. cd frontend && npm run dev")
    print("  2. Open http://localhost:5173")
    print("  3. Load the experiments and enable the Compare panel")
    print("  4. Drop additional .json files to compare")


if __name__ == "__main__":
    main()
