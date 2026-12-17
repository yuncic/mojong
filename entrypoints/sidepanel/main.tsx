import { createRoot } from 'react-dom/client';
import App from './App';

const root = document.getElementById('root');

if (!root) {
  throw new Error('사이드패널의 root 요소를 찾을 수 없습니다.');
}

createRoot(root).render(<App />);
