import { previewUrl, isImage } from '@/shared/attachment';
import type { useAttachment } from './useAttachment';
import styles from './AttachmentPreview.module.css';

export function AttachmentPreview({
  attachment,
}: {
  attachment: ReturnType<typeof useAttachment>;
}) {
  const { image, loading, error, clear, setError } = attachment;
  return (
    <>
      {(image || loading) && (
        <aside className={styles.preview} aria-label="첨부 파일">
          {image && isImage(image) && (
            <img
              src={previewUrl(image)}
              alt="첨부 이미지 미리보기"
              onError={() => {
                clear();
                setError('표시할 수 없는 이미지예요. 다시 첨부해 주세요.');
              }}
            />
          )}
          <span>{loading ? '파일 준비 중…' : (image?.name ?? '이미지 1장')}</span>
          <button type="button" onClick={clear} aria-label="첨부 파일 제거">
            ×
          </button>
        </aside>
      )}
      {error && (
        <small role="alert">
          {error}{' '}
          <button type="button" onClick={() => setError('')}>
            닫기
          </button>
        </small>
      )}
    </>
  );
}
