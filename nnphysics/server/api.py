"""
Server API for serving experiment data to the frontend.

Provides both REST API and file-based communication.
"""

from typing import Optional, List
from pathlib import Path
import json
from http.server import HTTPServer, SimpleHTTPRequestHandler
import threading

from ..logging.experiment import Experiment, ExperimentManager


class ExperimentAPIHandler(SimpleHTTPRequestHandler):
    """HTTP handler for experiment API."""
    
    experiments_dir = "experiments"
    
    def do_GET(self):
        """Handle GET requests."""
        
        if self.path == '/api/experiments':
            self.send_experiments_list()
        elif self.path.startswith('/api/experiment/'):
            name = self.path.split('/')[-1]
            self.send_experiment(name)
        elif self.path == '/api/latest':
            self.send_latest_experiment()
        else:
            # Serve static files
            super().do_GET()
    
    def send_json(self, data):
        """Send JSON response."""
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())
    
    def send_experiments_list(self):
        """Send list of available experiments."""
        manager = ExperimentManager(self.experiments_dir)
        experiments = manager.list_experiments()
        self.send_json({'experiments': experiments})
    
    def send_experiment(self, name: str):
        """Send experiment data."""
        manager = ExperimentManager(self.experiments_dir)
        try:
            exp = manager.load_experiment(name)
            data = exp.to_frontend_format()
            self.send_json(data)
        except FileNotFoundError:
            self.send_response(404)
            self.end_headers()
    
    def send_latest_experiment(self):
        """Send the most recent experiment."""
        manager = ExperimentManager(self.experiments_dir)
        experiments = manager.list_experiments()
        if experiments:
            # Get the most recent by modification time
            exp_files = sorted(
                Path(self.experiments_dir).glob("*.json"),
                key=lambda f: f.stat().st_mtime,
                reverse=True
            )
            if exp_files:
                exp = Experiment.load(str(exp_files[0]))
                data = exp.to_frontend_format()
                self.send_json(data)
                return
        
        self.send_response(404)
        self.end_headers()


def serve_experiments(
    host: str = 'localhost',
    port: int = 8765,
    experiments_dir: str = 'experiments'
):
    """Start the experiment server."""
    ExperimentAPIHandler.experiments_dir = experiments_dir
    server = HTTPServer((host, port), ExperimentAPIHandler)
    print(f"Serving experiments at http://{host}:{port}")
    server.serve_forever()


def export_for_frontend(
    experiment: Experiment,
    output_path: str = "frontend/public/data"
):
    """
    Export experiment data directly to frontend public folder.
    
    This is the simplest approach - just write JSON files that
    React can load with fetch().
    """
    output_dir = Path(output_path)
    output_dir.mkdir(parents=True, exist_ok=True)
    
    # Export full experiment
    data = experiment.to_frontend_format()
    
    filepath = output_dir / f"{experiment.name}.json"
    with open(filepath, 'w') as f:
        json.dump(data, f)
    
    print(f"Exported experiment to {filepath}")
    
    # Also update the experiments list
    list_file = output_dir / "experiments_list.json"
    if list_file.exists():
        with open(list_file, 'r') as f:
            exp_list = json.load(f)
    else:
        exp_list = {'experiments': []}
    
    if experiment.name not in exp_list['experiments']:
        exp_list['experiments'].append(experiment.name)
    
    with open(list_file, 'w') as f:
        json.dump(exp_list, f)
    
    return filepath
