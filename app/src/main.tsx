import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root';
// MapLibre's stylesheet must come before ours: styles.css overrides parts of it (the map's position, the scale
// and attribution colours, where the zoom buttons sit). The map itself is loaded later, on demand, so without
// this line its stylesheet would arrive after ours and win.
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
