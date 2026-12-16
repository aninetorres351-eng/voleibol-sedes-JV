import React, { useEffect, useState } from 'react';

interface InlineCommitInputProps {
  value: string;
  onCommit: (nextValue: string) => void;
  allowEmpty?: boolean;
  maxLength?: number;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
}

export const InlineCommitInput: React.FC<InlineCommitInputProps> = ({
  value,
  onCommit,
  allowEmpty = false,
  maxLength = 120,
  placeholder,
  ariaLabel,
  className = '',
}) => {
  const [draft, setDraft] = useState(value);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value);
    }
  }, [value, isFocused]);

  const commit = () => {
    const trimmed = draft.trim().slice(0, maxLength);
    if (!allowEmpty && trimmed.length === 0) {
      setDraft(value);
      return;
    }
    if (trimmed !== value) {
      onCommit(trimmed);
    }
  };

  return (
    <input
      type="text"
      value={draft}
      maxLength={maxLength}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={() => setIsFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setIsFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(value);
          setIsFocused(false);
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
};
