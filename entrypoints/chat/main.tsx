import { createRoot } from 'react-dom/client';
import ChatRoom from '@/features/chat/ChatRoom';

const root = document.getElementById('root');
if (!root) throw new Error('채팅 화면을 열 수 없습니다.');
createRoot(root).render(<ChatRoom fullPage />);
