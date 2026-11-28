import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import 'tdesign-react/es/style/index.css';
import './styles.css';
import { ChannelCopyPage } from './ops/channel-copy/ChannelCopyPage';
import type { Scenario } from './ops/channel-copy/mocks/api';

/** 截图脚本通过 ?scenario=partial 切到部分失败场景，默认走正常场景。 */
function scenarioFromQuery(): Scenario {
  const params = new URLSearchParams(window.location.search);
  return params.get('scenario') === 'partial' ? 'partial' : 'normal';
}

const scenario = scenarioFromQuery();

function App() {
  return (
    <Routes>
      <Route path="/workbench/ops/channel-copy" element={<ChannelCopyPage key={scenario} initialScenario={scenario} />} />
      <Route path="*" element={<Navigate to="/workbench/ops/channel-copy" replace />} />
    </Routes>
  );
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('#root not found');
}

createRoot(container).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
