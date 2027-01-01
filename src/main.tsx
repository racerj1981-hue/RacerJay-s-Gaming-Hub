import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GAMES_CATALOG } from './data/catalog';
import { resolveGameCover } from './utils/gameArtwork';
import './index.css';

// Hydrate catalog image paths with Vite-bundled hashed asset URLs so every cover loads cleanly in dev & production builds
for (const game of GAMES_CATALOG) {
  const bundled = resolveGameCover(game.id, game.coverImage);
  if (bundled) {
    game.coverImage = bundled;
    if (game.heroImage) {
      game.heroImage = bundled;
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
