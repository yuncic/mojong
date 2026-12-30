import { memo, useEffect, useState } from 'react';
import { FiAlertCircle, FiCheck, FiCode, FiCopy } from 'react-icons/fi';
import { HighlightedCode, languageName } from './HighlightedCode';
import styles from './CodeBlock.module.css';

type CodeProps = { code: string; language: string };
type CopyResult = 'success' | 'error';

function CopyButton({ code, language }: CodeProps) {
  const [result, setResult] = useState<{ status: CopyResult; source: string }>();
  const status = result?.source === code ? result.status : undefined;
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(undefined), 2500);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setResult({ status: 'success', source: code });
    } catch {
      setResult({ status: 'error', source: code });
    }
  }

  const Icon = status === 'success' ? FiCheck : status === 'error' ? FiAlertCircle : FiCopy;
  const label = status === 'success' ? '복사됨' : status === 'error' ? '복사 실패' : '복사';
  return (
    <button
      type="button"
      className={styles.copy}
      aria-label={`${language} 복사`}
      data-result={status}
      onClick={copy}
    >
      <Icon aria-hidden="true" />
      <span aria-live="polite">{label}</span>
    </button>
  );
}

export const CodeBlock = memo(({ code, language }: CodeProps) => {
  const title = languageName(language);
  return (
    <div className={styles.block}>
      <div className={styles.bar}>
        <span className={styles.language}>
          <FiCode aria-hidden="true" />
          {title}
        </span>
        <CopyButton code={code} language={title} />
      </div>
      <pre tabIndex={0} aria-label={title}>
        <code>
          <HighlightedCode code={code} language={language} />
        </code>
      </pre>
    </div>
  );
});
