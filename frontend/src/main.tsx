import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
// tokens.css and global.css are linked from index.html, so they're there before the first paint.
import { makeQueryClient } from './api/queryClient';
import { TooltipProvider } from './components/Tooltip';
import { App } from './App';

const queryClient = makeQueryClient();

// No <StrictMode>: people run Accountable with `npm run dev`, React's development build, where
// StrictMode draws every component twice. With the large data set that made each screen take
// 540–970ms to show; without it, 350–590ms (see docs/STATUS.md, Phase 8).
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <TooltipProvider delayDuration={300}>
      <App />
    </TooltipProvider>
  </QueryClientProvider>,
);
