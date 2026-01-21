"""
Trainer - Handles the training loop with observation hooks.
"""

from typing import Dict, Optional, Any, Callable, List
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from tqdm import tqdm

from ..logging.experiment import Experiment


class Trainer:
    """
    Training loop with integrated observation.
    
    Usage:
        trainer = Trainer(model, optimizer, experiment)
        trainer.train(train_loader, n_epochs=10)
    """
    
    def __init__(
        self,
        model: nn.Module,
        optimizer: torch.optim.Optimizer,
        experiment: Experiment,
        loss_fn: Optional[Callable] = None,
        device: str = "auto",
        scheduler: Optional[torch.optim.lr_scheduler._LRScheduler] = None
    ):
        self.model = model
        self.optimizer = optimizer
        self.experiment = experiment
        self.scheduler = scheduler
        
        # Auto-detect device
        if device == "auto":
            self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        else:
            self.device = torch.device(device)
        
        self.model.to(self.device)
        
        # Default loss function
        self.loss_fn = loss_fn or nn.CrossEntropyLoss()
        
        # Register observation hooks
        if hasattr(self.model, 'register_observation_hooks'):
            self.model.register_observation_hooks()
        
        # Training state
        self.global_step = 0
        self.current_epoch = 0
    
    def train_step(
        self, 
        batch: Dict[str, torch.Tensor]
    ) -> Dict[str, torch.Tensor]:
        """Single training step."""
        
        self.model.train()
        
        # Clear activation store
        if hasattr(self.model, 'store'):
            self.model.store.clear()
            self.model.store.enable()
        
        # Move to device
        x = batch['x'].to(self.device)
        y = batch['y'].to(self.device)
        
        # Forward pass
        self.optimizer.zero_grad()
        logits = self.model(x)
        
        # Compute loss
        loss = self.loss_fn(logits, y)
        
        # Backward pass
        loss.backward()
        
        # Step optimizer
        self.optimizer.step()
        
        return {
            'logits': logits,
            'loss': loss,
        }
    
    def train_epoch(
        self,
        train_loader: DataLoader,
        log_every: int = 1
    ) -> Dict[str, float]:
        """Train for one epoch."""
        
        epoch_loss = 0.0
        n_batches = 0
        
        pbar = tqdm(train_loader, desc=f"Epoch {self.current_epoch}")
        
        for batch_data in pbar:
            # Handle different batch formats
            if isinstance(batch_data, (list, tuple)):
                x, y = batch_data
                batch = {'x': x, 'y': y}
            elif isinstance(batch_data, dict):
                batch = batch_data
            else:
                raise ValueError(f"Unknown batch format: {type(batch_data)}")
            
            # Training step
            outputs = self.train_step(batch)
            
            # Log observations
            if self.global_step % log_every == 0:
                self.experiment.log_step(
                    self.model,
                    {'x': batch['x'].to(self.device), 'y': batch['y'].to(self.device)},
                    outputs,
                    self.global_step
                )
            
            # Update metrics
            loss_val = outputs['loss'].item()
            epoch_loss += loss_val
            n_batches += 1
            
            pbar.set_postfix({'loss': f'{loss_val:.4f}'})
            
            self.global_step += 1
        
        # Step scheduler if present
        if self.scheduler is not None:
            self.scheduler.step()
        
        self.current_epoch += 1
        
        return {
            'epoch': self.current_epoch,
            'loss': epoch_loss / n_batches,
        }
    
    def train(
        self,
        train_loader: DataLoader,
        n_epochs: int,
        log_every: int = 1,
        save_every: int = 10,
        val_loader: Optional[DataLoader] = None
    ):
        """Full training loop."""
        
        for epoch in range(n_epochs):
            metrics = self.train_epoch(train_loader, log_every)
            
            # Validation
            if val_loader is not None:
                val_metrics = self.evaluate(val_loader)
                print(f"Epoch {epoch}: loss={metrics['loss']:.4f}, "
                      f"val_loss={val_metrics['loss']:.4f}, "
                      f"val_acc={val_metrics.get('accuracy', 0):.4f}")
            else:
                print(f"Epoch {epoch}: loss={metrics['loss']:.4f}")
            
            # Save checkpoint
            if (epoch + 1) % save_every == 0:
                self.experiment.save(f"{self.experiment.name}_epoch{epoch+1}.json")
        
        # Final save
        self.experiment.save()
    
    def evaluate(
        self,
        data_loader: DataLoader
    ) -> Dict[str, float]:
        """Evaluate on a dataset."""
        
        self.model.eval()
        total_loss = 0.0
        total_correct = 0
        total_samples = 0
        
        with torch.no_grad():
            for batch_data in data_loader:
                if isinstance(batch_data, (list, tuple)):
                    x, y = batch_data
                else:
                    x, y = batch_data['x'], batch_data['y']
                
                x = x.to(self.device)
                y = y.to(self.device)
                
                logits = self.model(x)
                loss = self.loss_fn(logits, y)
                
                total_loss += loss.item() * x.size(0)
                
                if logits.dim() > 1 and logits.size(-1) > 1:
                    preds = logits.argmax(dim=-1)
                    total_correct += (preds == y).sum().item()
                
                total_samples += x.size(0)
        
        results = {
            'loss': total_loss / total_samples,
        }
        
        if total_correct > 0:
            results['accuracy'] = total_correct / total_samples
        
        return results


def create_optimizer(
    model: nn.Module,
    name: str = "adam",
    lr: float = 1e-3,
    weight_decay: float = 0.0,
    **kwargs
) -> torch.optim.Optimizer:
    """Factory function for creating optimizers."""
    
    optimizers = {
        'sgd': torch.optim.SGD,
        'adam': torch.optim.Adam,
        'adamw': torch.optim.AdamW,
        'rmsprop': torch.optim.RMSprop,
    }
    
    if name.lower() not in optimizers:
        raise ValueError(f"Unknown optimizer: {name}")
    
    return optimizers[name.lower()](
        model.parameters(),
        lr=lr,
        weight_decay=weight_decay,
        **kwargs
    )
