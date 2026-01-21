# NN Physics Lab 🔬

**Visualize neural network internals during training**

A tool for the Physics of AI research community to observe and understand how neural networks learn.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Python](https://img.shields.io/badge/python-3.9+-blue.svg)
![React](https://img.shields.io/badge/react-18-blue.svg)

## What is this?

NN Physics Lab lets you:

- 📊 **Track activation frequencies** - Which neurons fire and how often?
- 📈 **Observe weight dynamics** - Do weights go down then up? Find non-monotonic patterns.
- 🔄 **Compare training runs** - Different optimizers, learning rates, regularization side-by-side
- 🎯 **Follow individual weights** - Pin specific weights and track their full trajectory
- 📐 **Visualize geometry** - Pairwise distances between samples in each layer
- ⏮️ **Time travel** - Scrub through training like a video, pause, go back

Inspired by the "Physics of AI" approach: treating deep learning as a natural phenomenon to observe and characterize.

## Quick Start

### 1. Install Python package

```bash
cd nn-physics-lab
pip install -e .
```

### 2. Run an experiment

```bash
python examples/train_mnist.py
```

This trains a ResidualMLP on MNIST while logging:
- Loss and accuracy every step
- Activation statistics per layer
- Gradient norms and flow
- Sentinel weights (individual weights tracked across training)
- Per-sample losses
- Pairwise distances between samples

### 3. Start the visualizer

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and load the experiment JSON file.

## Features

### Timeline Control
Scrub through training steps like a video. Play, pause, speed up, jump to any point.

### Activation Analysis
- Per-neuron activation frequencies
- Dead neuron detection (always 0) and saturated neuron detection (always 1)
- Filter and sort neurons interactively
- Track how activation patterns evolve during training

### Weight Dynamics
- Layer-wise weight norms over time
- **Sentinel weights**: Track specific individual weights across training
- **Non-monotonic detection**: Find weights that change direction (Simon's hypothesis: weights often go down then up!)
- Pin weights you're interested in for detailed tracking

### Gradient Flow
- Global gradient norm
- Per-layer gradient norms
- Gradient flow visualization

### Experiment Comparison
- Load multiple experiments
- Compare loss/accuracy curves
- See configuration differences highlighted

### Geometry
- Pairwise distances between tracked samples
- View in input space or any hidden layer
- Watch how representations separate during training

## Architecture

```
nn-physics-lab/
├── nnphysics/           # Python package
│   ├── models/          # ObservableModule, ResidualMLP
│   ├── logging/         # Observers (scalars, activations, gradients, weights, samples, geometry)
│   ├── datasets/        # MNIST, CIFAR, synthetic data generators
│   ├── training/        # Trainer with integrated logging
│   └── server/          # API for serving experiment data
├── frontend/            # React visualization
│   └── src/
│       ├── components/  # UI components
│       │   └── panels/  # Loss, Activations, Gradients, Weights, Samples, Geometry, Comparison
│       └── stores/      # Zustand state management
└── examples/            # Example training scripts
```

## Creating Your Own Experiments

```python
from nnphysics.models import ResidualMLP
from nnphysics.logging import Experiment, ScalarObserver, WeightObserver
from nnphysics.training import Trainer

# Create model
model = ResidualMLP(input_dim=784, output_dim=10, d_model=64, n_blocks=3)

# Create experiment with observers
experiment = Experiment("my_experiment")
experiment.add_observer(ScalarObserver())
experiment.add_observer(WeightObserver(n_sentinels=200))

# Train with logging
trainer = Trainer(model, optimizer, experiment)
trainer.train(train_loader, n_epochs=5, log_every=1)

# Save
experiment.save()
```

## Logging Strategy

We use a three-tier approach to balance detail vs. storage:

| Tier | Frequency | What |
|------|-----------|------|
| Scalars | Every step | Loss, accuracy, global norms |
| Distributions | Every N steps | Histograms, per-neuron stats |
| Checkpoints | Every M steps | Full weight snapshots, pairwise distances |

Plus: **Sentinel weights** — specific individual weights tracked every step for microscopic dynamics.

## Comparing Different Setups

```bash
python examples/compare_optimizers.py
```

This trains the same model with:
- SGD baseline
- SGD with weight decay
- Adam baseline
- AdamW with weight decay
- Adam with high learning rate

Load all experiments in the visualizer and use the Compare panel to see differences.

## Roadmap

- [ ] WebSocket for live training visualization
- [ ] More model architectures (Transformers, CNNs)
- [ ] Feature attribution / interpretability tools
- [ ] Export to publication-ready figures
- [ ] Collaborative annotations

## Contributing

This is an open research tool. Contributions welcome!

1. Fork the repo
2. Create a feature branch
3. Make your changes
4. Submit a PR

## Acknowledgments

Inspired by:
- [Transformer Circuits](https://transformer-circuits.pub/) - Anthropic's interpretability research
- [Physics of AI](https://kindxiaoming.github.io/blog/) - Ziming Liu's blog
- [Towards an Empirical Theory of Deep Learning](https://arxiv.org/abs/2106.07031) - Preetum Nakkiran's thesis

## License

MIT License - use freely for research and learning!
