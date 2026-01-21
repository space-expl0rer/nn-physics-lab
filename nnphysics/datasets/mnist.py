"""
Dataset loaders for NN Physics Lab.
"""

from typing import Tuple, Optional, Callable
import torch
from torch.utils.data import DataLoader, TensorDataset
from torchvision import datasets, transforms


def load_mnist(
    data_dir: str = "./data",
    batch_size: int = 64,
    train: bool = True,
    flatten: bool = True,
    normalize: bool = True,
    subset_size: Optional[int] = None
) -> Tuple[DataLoader, torch.Tensor, torch.Tensor]:
    """
    Load MNIST dataset.
    
    Args:
        data_dir: Directory to store/load data
        batch_size: Batch size for DataLoader
        train: Load training set if True, test set if False
        flatten: Flatten images to 1D vectors
        normalize: Apply standard normalization
        subset_size: If set, only use first N samples
    
    Returns:
        DataLoader, full X tensor, full Y tensor
    """
    
    transform_list = [transforms.ToTensor()]
    
    if normalize:
        transform_list.append(transforms.Normalize((0.1307,), (0.3081,)))
    
    if flatten:
        transform_list.append(transforms.Lambda(lambda x: x.view(-1)))
    
    transform = transforms.Compose(transform_list)
    
    dataset = datasets.MNIST(
        root=data_dir,
        train=train,
        download=True,
        transform=transform
    )
    
    # Extract full tensors for sample tracking
    if flatten:
        all_x = dataset.data.float().view(-1, 784) / 255.0
        if normalize:
            all_x = (all_x - 0.1307) / 0.3081
    else:
        all_x = dataset.data.float().unsqueeze(1) / 255.0
        if normalize:
            all_x = (all_x - 0.1307) / 0.3081
    
    all_y = dataset.targets
    
    # Subset if requested
    if subset_size is not None:
        all_x = all_x[:subset_size]
        all_y = all_y[:subset_size]
        # Create a subset dataset
        dataset = TensorDataset(all_x, all_y)
    
    loader = DataLoader(
        dataset if subset_size is None else dataset,
        batch_size=batch_size,
        shuffle=train
    )
    
    return loader, all_x, all_y


def load_cifar10(
    data_dir: str = "./data",
    batch_size: int = 64,
    train: bool = True,
    flatten: bool = False,
    normalize: bool = True,
    subset_size: Optional[int] = None
) -> Tuple[DataLoader, torch.Tensor, torch.Tensor]:
    """Load CIFAR-10 dataset."""
    
    transform_list = [transforms.ToTensor()]
    
    if normalize:
        transform_list.append(
            transforms.Normalize(
                (0.4914, 0.4822, 0.4465), 
                (0.2470, 0.2435, 0.2616)
            )
        )
    
    if flatten:
        transform_list.append(transforms.Lambda(lambda x: x.view(-1)))
    
    transform = transforms.Compose(transform_list)
    
    dataset = datasets.CIFAR10(
        root=data_dir,
        train=train,
        download=True,
        transform=transform
    )
    
    # For CIFAR, we need to transform the data
    all_x = torch.stack([transform(img) for img, _ in dataset])
    all_y = torch.tensor([label for _, label in dataset])
    
    if subset_size is not None:
        all_x = all_x[:subset_size]
        all_y = all_y[:subset_size]
        dataset = TensorDataset(all_x, all_y)
    
    loader = DataLoader(
        dataset if subset_size is None else dataset,
        batch_size=batch_size,
        shuffle=train
    )
    
    return loader, all_x, all_y
