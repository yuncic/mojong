import { useEffect, useEffectEvent, useRef, useState, type ClipboardEvent } from 'react';
import {
  attachmentSchema,
  attachmentType,
  maxAttachmentBytes,
  type Attachment,
} from '@/shared/attachment';

export function useAttachment(disabled = false) {
  const [image, setImage] = useState<Attachment>();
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

  function clearSubmitted() {
    // 접수를 기다리는 동안 새로 고른 파일이나 읽기 중인 파일은 유지한다.
    if (image) setImage((selected) => (selected === image ? undefined : selected));
  }

  function paste(event: ClipboardEvent<HTMLFormElement>) {
    const files = Array.from(event.clipboardData.files);
    if (!files.length) return;
    event.preventDefault();
    attach(files);
  }

  function attach(files: File[]) {
    if (disabled) return;
    if (files.length !== 1 || image || current.current) {
      setError('파일은 한 번에 하나만 첨부할 수 있어요.');
      return;
    }
    const file = files[0]!;
    const type = attachmentType(file);
    if (!type || !file.size || file.size > maxAttachmentBytes) {
      setError('5MB 이하의 PNG, JPEG, WebP, PDF, TXT, MD, CSV 파일을 첨부해 주세요.');
      return;
    }
    const reader = new FileReader();
    current.current = reader;
    setLoading(true);
    setError('');
    reader.onloadend = async () => {
      if (current.current !== reader) return;
      let valid = !reader.error && typeof reader.result === 'string';
      if (valid && type.startsWith('image/')) {
        const preview = new Image();
        preview.src = reader.result as string;
        valid = await preview.decode().then(
          () => true,
          () => false,
        );
      }
      if (current.current !== reader) return;
      current.current = null;
      setLoading(false);
      const parsed = attachmentSchema.safeParse({
        type,
        name: file.name,
        base64: typeof reader.result === 'string' ? reader.result.split(',')[1] : undefined,
      });
      if (valid && parsed.success) setImage(parsed.data);
      else setError('파일을 읽지 못했어요. 다시 첨부해 주세요.');
    };
    reader.readAsDataURL(file);
  }

  const attachDroppedFiles = useEffectEvent(attach);

  // The file list is only readable on drop. Leave text drags to the editor.
  useEffect(() => {
    function show(event: DragEvent) {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
      setDragging(!disabled);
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
  }, [disabled]);

  return { image, error, loading, clear, clearSubmitted, paste, attach, setError, dragging };
}
