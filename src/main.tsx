import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import './shell/styles.css';
import './shell/editor.css';
import { App } from './shell-connect/App.tsx';

createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);
