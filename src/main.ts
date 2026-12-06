import './styles/index.css';
import { startApp } from './app/app';

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app element');
startApp(root);
