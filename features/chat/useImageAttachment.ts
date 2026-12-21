import { useEffect, useEffectEvent, useRef, useState, type ClipboardEvent } from 'react';
import { imageAttachment, imageTypes, maxImageBytes, type ImageAttachment } from '@/shared/image';

export function useImageAttachment() {
  const [image, setImage] = useState<ImageAttachment>();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const current = useRef<FileReader | null>(null);

  function clear() {
    current.current?.abort();
    current.current = null;
    setLoading(false);
    setImage(undefined);
    setError('');
  }

  function paste(event: ClipboardEvent<HTMLFormElement>) {
    const files = Array.from(event.clipboardData.files);
    if (!files.length) return;
    event.preventDefault();
    attach(files);
  }

  function attach(files: File[]) {
    if (files.length !== 1 || image || current.current) {
      setError('이미지는 한 번에 한 장만 첨부할 수 있어요.');
      return;
    }
    const file = files[0]!;
    if (!imageTypes.some((type) => type === file.type) || !file.size || file.size > maxImageBytes) {
      setError('5MB 이하의 PNG, JPEG, WebP 이미지를 첨부해 주세요.');
      return;
    }
    const reader = new FileReader();
    current.current = reader;
    setLoading(true);
    setError('');
    reader.onloadend = async () => {
      if (current.current !== reader) return;
      const preview = new Image();
      if (typeof reader.result === 'string') preview.src = reader.result;
      const valid = await preview.decode().then(
        () => true,
        () => false,
      );
      if (current.current !== reader) return;
      current.current = null;
      setLoading(false);
      const parsed = imageAttachment.safeParse({
        type: file.type,
        base64: typeof reader.result === 'string' ? reader.result.split(',')[1] : undefined,
      });
      if (valid && parsed.success) setImage(parsed.data);
      else setError('이미지를 읽지 못했어요. 다시 첨부해 주세요.');
    };
    reader.readAsDataURL(file);
  }

  const attachDroppedFiles = useEffectEvent(attach);

  // The file list is only readable on drop. Leave text drags to the editor.
  useEffect(() => {
    function show(event: DragEvent) {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      setDragging(true);
    }
    function leave(event: DragEvent) {
      if (!event.relatedTarget) setDragging(false);
    }
    function drop(event: DragEvent) {
      setDragging(false);
      const transfer = event.dataTransfer;
      if (!transfer?.types.includes('Files')) return;
      event.preventDefault();
      attachDroppedFiles(Array.from(transfer.files));
    }
    window.addEventListener('dragenter', show);
    window.addEventListener('dragover', show);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop, true);
    return () => {
      window.removeEventListener('dragenter', show);
      window.removeEventListener('dragover', show);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop, true);
    };
  }, []);

  return { image, error, loading, clear, paste, setError, dragging };
}
