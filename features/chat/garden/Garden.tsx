import type { ReactNode } from 'react';
import styles from './Garden.module.css';

function Landscape() {
  return (
    <svg
      className={styles.land}
      viewBox="0 0 800 192"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path fill="#cfe9b6" d="M0 87Q70 52 179 89T420 97T685 79Q751 57 800 72V192H0Z" />
      <path fill="#afd995" d="M0 114Q86 67 213 106T512 100T800 107V192H0Z" />
      <path fill="#90c77f" d="M0 106Q57 129 185 111T491 119T800 108V192H0Z" />
      <path fill="#b97951" d="M0 136Q115 112 395 115T800 136V192H0Z" />
      <path fill="#e2a676" d="M0 141Q98 116 400 118T800 141V176Q396 194 0 176Z" />
      <g fill="#c48a60">
        {[18, 72, 141, 205, 273, 338, 407, 472, 536, 604, 666, 718, 780].map((x, i) => (
          <ellipse key={x} cx={x} cy={143 + ((i * 19) % 31)} rx={i % 2 ? 5 : 3} ry="2" />
        ))}
      </g>
    </svg>
  );
}

export function Garden({ compact = false, children }: { compact?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-label="모종 화단" className={styles.garden} data-compact={compact}>
      <Landscape />
      <i className={styles.sun} aria-hidden="true" />
      <i className={styles.cloud} aria-hidden="true" />
      <i className={styles.flowers} aria-hidden="true" />
      {children}
    </div>
  );
}

type PlantedSlotProps = {
  name: string;
  character: string;
  speaking: boolean;
  onChoose: () => void;
  onVisit?: () => void;
  disabled: boolean;
  children: ReactNode;
};

export function PlantedSlot({
  name,
  character,
  speaking,
  onChoose,
  onVisit,
  disabled,
  children,
}: PlantedSlotProps) {
  return (
    <div className={styles.slot}>
      <button
        type="button"
        className={styles.plant}
        data-talking={speaking}
        aria-haspopup="dialog"
        aria-label={`${name} ${character} 캐릭터 변경`}
        title="캐릭터 변경"
        onClick={onChoose}
      >
        {children}
      </button>
      {onVisit ? (
        <button
          type="button"
          className={styles.tag}
          disabled={disabled}
          onClick={onVisit}
          aria-label={`${name} 탭 보기`}
          title={`${name} 탭 보기`}
        >
          {name} ↗
        </button>
      ) : (
        <span className={styles.tag}>{name}</span>
      )}
    </div>
  );
}

type EmptySlotProps = {
  name: string;
  existing: boolean;
  pending: boolean;
  disabled: boolean;
  onInvite: () => void;
};

export function EmptySlot({ name, existing, pending, disabled, onInvite }: EmptySlotProps) {
  const action = existing ? '탭 보기' : '탭 열기';
  const symbol = existing ? '↗' : '+';
  const label = existing ? '탭 확인' : name;
  return (
    <div className={styles.slot}>
      <button
        type="button"
        className={styles.add}
        disabled={disabled || pending}
        onClick={onInvite}
        aria-label={`${name} ${pending ? '연결 중' : action}`}
        title={`${name} ${action}`}
      >
        <span className={styles.plus} aria-hidden="true">
          {pending ? '…' : symbol}
        </span>
        <span className={styles.tag}>{pending ? '연결 중' : label}</span>
      </button>
    </div>
  );
}
